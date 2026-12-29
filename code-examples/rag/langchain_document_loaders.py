import os
from langchain_community.document_loaders import (
    TextLoader,
    PyPDFLoader,
    Docx2txtLoader,
    UnstructuredMarkdownLoader,
    CSVLoader
)

def load_single_file(file_path: str):
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".txt":
        loader = TextLoader(file_path, encoding="utf-8")
    elif ext == ".pdf":
        loader = PyPDFLoader(file_path)
    elif ext == ".docx":
        loader = Docx2txtLoader(file_path)
    elif ext == ".md":
        loader = UnstructuredMarkdownLoader(file_path)
    elif ext == ".csv":
        loader = CSVLoader(file_path)
    else:
        print(f"不支持该格式：{file_path}")
        return []
    return loader.load()


# 测试示例
if __name__ == "__main__":
    file_list = [
        "demo.txt",
        "demo.pdf",
        "demo.docx",
        "demo.md",
        "demo.csv",
        "test.xxx"
    ]
    all_docs = []
    for fp in file_list:
        docs = load_single_file(fp)
        all_docs.extend(docs)
    print(f"总共加载 document 数量：{len(all_docs)}")
