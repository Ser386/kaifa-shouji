class QwenEmbeddings(Embeddings):
    """
    封装百炼text-embedding-v4模型，实现langchain embeddings接口
    langchain embeddings接口要求实现两个方法:
    (1) embed_documents: 批量对文档做向量化的方法(向量入库调用)
    (2) embed_query: 单条查询向量（检索时候调用）
    FAISS里面有两个核心方法from_documents(从文档中构建vectordb的方法)/add_documents(将新文档加入现有向量库的方法)/similarity_search
    会在内部自动调用这两个方法完成向量化和检索
    """
    def __init__(self,dim:int=1024):
        self.dim=dim
        self.client=OpenAI(api_key=settings.BAILIAN_API_KEY,base_url=settings.BAILIAN_BASE_URL)
    def embed_documents(self,texts:List[str])->List[List[float]]:
        embeddings=[]
        for i,text in enumerate(texts):
            try:
                resp=self.client.embeddings.create(
                    model=settings.EMBEDDING_MODEL,
                    input=text,
                    dimensions=self.dim 
                )
                embeddings.append(resp.data[0].embedding) #取出某一条知识的向量化列表
                if (i+1) % 10==0:
                    print(f"[embedding]已处理{i+1}/len({texts})条文本")
            except Exception as e:
                print(f"当前{text}文本嵌入发生错误:{e}")
        return embeddings
    def embed_query(self, text:str)->List[float]:
        try:
            resp=self.client.embeddings.create(
                                model=settings.EMBEDDING_MODEL,
                                input=text,
                                dimensions=self.dim)
            return resp.data[0].embedding
        except Exception as e:
            print(f"当前{text}文本嵌入发生错误:{e}")
            return [0.0]*self.dim #返回全0.0的1024维向量
