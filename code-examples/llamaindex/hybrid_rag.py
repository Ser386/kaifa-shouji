"""
pip install llama_index
pip install llama-index-embeddings-openai-like llama-index-llms-openai-like llama-index-vector-stores-faiss llama-index-retrievers-bm25

新闻RAG步骤（LlamaIndex实现）：
(1) 新闻文档读取(txt/pdf/csv/docx) -> SimpleDirectoryReader（自动按扩展名选择解析器）
(2) 文档分块 -> SentenceSplitter->chunk(langchain)、node(llama-index)
(3) 分块向量化存入FAISS -> FaissVectorStore + VectorStoreIndex
(4) 混合检索(向量+BM25) + RRF融合排序 -> QueryFusionRetriever(mode="reciprocal_rerank")
(5) 检索结果交给LLM生成 -> RetrieverQueryEngine

依赖安装：
pip install llama-index-core llama-index-llms-openai-like llama-index-embeddings-openai-like \
    llama-index-vector-stores-faiss llama-index-retrievers-bm25 \
    faiss-cpu pypdf docx2txt
"""
import os
import re
from llama_index.core import (
    SimpleDirectoryReader,
    VectorStoreIndex,
    StorageContext,
    Settings,
    load_index_from_storage,
)
from llama_index.core.node_parser import SentenceSplitter
from llama_index.core.retrievers import QueryFusionRetriever
from llama_index.core.query_engine import RetrieverQueryEngine
from llama_index.embeddings.openai_like import OpenAILikeEmbedding
from llama_index.llms.openai_like import OpenAILike
from llama_index.vector_stores.faiss import FaissVectorStore
from llama_index.retrievers.bm25 import BM25Retriever
import faiss
from config import settings

# ========== 全局配置：百炼 embedding + qwen-plus（LlamaIndex通过Settings统一注入，无需自己封装模型类） ==========
Settings.embed_model = OpenAILikeEmbedding(
    model_name=settings.EMBEDDING_MODEL,          # text-embedding-v4
    api_key=settings.BAILIAN_API_KEY,
    api_base=settings.BAILIAN_BASE_URL,
    dimensions=settings.EMBEDDING_DIM,       # 1024维
    embed_batch_size=5,  # 向量化时支持批次向量化
)
Settings.llm = OpenAILike(
    model=settings.LLM_MODEL,
    api_key=settings.BAILIAN_API_KEY,
    api_base=settings.BAILIAN_BASE_URL,
    is_chat_model=True #对话补全接口 chat completion
)
# 分块器
Settings.node_parser = SentenceSplitter(
    chunk_size=settings.CHUNK_SIZE,
    chunk_overlap=settings.CHUNK_OVERLAP,
)

# ========== step1: 文档读取（一个Reader替代原来4个Loader的if-else） ==========
def load_documents(file_dir: str):
    """SimpleDirectoryReader自动根据扩展名选择解析器(txt/pdf/docx/csv)"""
    documents = SimpleDirectoryReader(
        input_dir=file_dir, recursive=True, filename_as_id=True
    ).load_data()
    # 修正metadata中的来源：完整路径 -> 文件名(如 news4)
    for doc in documents:
        source = doc.metadata.get("file_path", "") #从元数据拿 `file_path`（完整文件路径）
        doc.metadata["source"] = re.split(r"[\\/]", source)[-1].rsplit(".", 1)[0] #正则分割，同时兼容 Windows 的反斜杠 `\` 和 Linux / Mac 的斜杠 `/`
    print(f"[文档读取] 成功加载，一共{len(documents)}个文档片段")
    return documents


# ========== step2+step3: 分块 -> 向量化 -> 存入FAISS（有本地索引则直接加载） ==========
def get_index(documents=None):
    os.makedirs(settings.FAISS_INDEX_DIR, exist_ok=True)
    # 本地已有索引：直接加载（faiss索引+docstore元数据）
    if documents is None:
        if os.path.exists(os.path.join(settings.FAISS_INDEX_DIR, "docstore.json")):
            print("[向量库] 加载本地存储的FAISS索引")
            vector_store = FaissVectorStore.from_persist_dir(settings.FAISS_INDEX_DIR) #构建vector_store对象
            storage_context = StorageContext.from_defaults(
                persist_dir=settings.FAISS_INDEX_DIR, vector_store=vector_store
            )
            #一次性加载storage_context: 将向量、元数据、id.... 一切持久化存储的数据都一次性加载到内存向量库中
            return load_index_from_storage(storage_context) # index
        raise ValueError("本地无索引，请先传入documents执行入库")
    print("====")
    # 新建索引：node_parser先分块 -> VectorStoreIndex内部自动调用embed_model向量化 -> 写入FAISS
    nodes = Settings.node_parser.get_nodes_from_documents(documents,show_progress=True)
    print("nodes:",nodes)
    # 创建faiss向量数据库对象,IndexFlatL2不用任何优化算法做向量持久化和检索  HNSW --
    vector_store = FaissVectorStore(faiss_index=faiss.IndexFlatL2(settings.EMBEDDING_DIM))
    print("vector_store:",vector_store)
    # 构建存储
    """
    StorageContext 是 LlamaIndex 里统一管理“索引数据存到哪”的容器。它内部装着三块存储：
        docstore —— 按 node_id 保存分块后的 Node，包括文本、source 等元数据
        index_store —— 存索引结构本身（比如向量 ID 和 node ID 的对应关系）
        vector_store —— 存向量和检索逻辑
    """
    storage_context = StorageContext.from_defaults(vector_store=vector_store)
    print("storage_context:",storage_context)
    #按照storage_context提供的格式构建索引，打印进度
    index = VectorStoreIndex(nodes, storage_context=storage_context,show_progress=True)
    print("index:",index)
    # 将构建完的索引持久化到磁盘上，供下次直接加载
    index.storage_context.persist(persist_dir=settings.FAISS_INDEX_DIR)  # 持久化到磁盘
    print(f"[向量库] 成功将{len(nodes)}个文本块存入向量库")
    return index


# ========== step4+step5: 混合检索(RRF融合) -> LLM生成 ==========
def build_query_engine(index, top_k: int = 5):
    # 实例化一个向量检索器
    vector_retriever = index.as_retriever(similarity_top_k=top_k)
    # 实例化一个BM25检索器（基于索引中的全部节点）
    bm25_retriever = BM25Retriever.from_defaults(index=index, similarity_top_k=top_k)
    # RRF融合：mode="reciprocal_rerank"即倒数排名融合，无需手写融合公式
    # num_queries=1表示不改写query；改为>1可让LLM自动生成多个变体query提升召回
    # 实例化混合检索器对象，包含稀疏检索+稠密检索
    fusion_retriever = QueryFusionRetriever(
        [vector_retriever, bm25_retriever],
        llm=Settings.llm, #指定生成模型
        similarity_top_k=top_k,
        num_queries=1,
        mode="reciprocal_rerank",
    )
    # 检索结果自动拼装成context上下文交给LLM生成答案
    return RetrieverQueryEngine.from_args(fusion_retriever) #llm怎么生成？


if __name__ == "__main__":
    file_dir = r"D:\zsy\Documents\lecture24-llamaindex\data\uploads" #替换成你自己的文件路径
    # 入库阶段：读取 -> 分块 -> 向量化
    documents = load_documents(file_dir)
    index = get_index(documents=None)  #index = get_index(documents)--从头文档分块->向量化->检索
    # 检索问答阶段（已有索引时可只执行: index = get_index()）
    query_engine = build_query_engine(index)
    response = query_engine.query("2026年7月份，新能源汽车月度新车销量") #7月中国汽车产销情况如何？
    print(response)
