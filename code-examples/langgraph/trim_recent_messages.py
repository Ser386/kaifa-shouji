import os

from dotenv import load_dotenv
from langchain_core.messages import HumanMessage, RemoveMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, MessagesState, StateGraph

load_dotenv()

llm = ChatOpenAI(
    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,
)

# MessagesState 已经内置了 messages: Annotated[list[AnyMessage], add_messages]
class RecentMessagesState(MessagesState):
    keep_last: int


def answer_node(state: RecentMessagesState) -> dict:
    reply = llm.invoke(state["messages"])
    return {"messages": [reply]}


def trim_old_messages(state: RecentMessagesState) -> dict:
    messages = state["messages"]
    keep_last = state["keep_last"]
    if keep_last < 0:
        raise ValueError("keep_last 必须大于或等于 0")

    # 切出需要删除的旧消息，keep_last 为 0 时切出全部消息。
    old_messages = messages[:max(0, len(messages) - keep_last)]
    # MessagesState 的 add_messages reducer 会按 ID 应用删除操作。
    return {
        "messages": [
            RemoveMessage(id=message.id) #生成元素
            for message in old_messages # 循环
            if message.id is not None #条件
        ]
    }


trim_builder = StateGraph(RecentMessagesState)
trim_builder.add_node("answer", answer_node)
trim_builder.add_node("trim", trim_old_messages)
trim_builder.add_edge(START, "answer")
trim_builder.add_edge("answer", "trim")
trim_builder.add_edge("trim", END)
trim_graph = trim_builder.compile()


if __name__ == "__main__":
    questions = [
        "请用一句话解释什么是 LangGraph。",
        "请用一句话解释怎么裁剪 LangGraph 的消息历史。",
    ]
    history = []
    for question in questions:
        result = trim_graph.invoke({
            "messages": [*history, HumanMessage(content=question)],
            "keep_last": 2,
        })
        history = result["messages"]

    print("\n裁剪后保留的消息：")
    for message in history:
        print(f"[{message.type}] {message.content}")
