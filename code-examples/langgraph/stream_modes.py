import os
from typing import Annotated,TypedDict

from dotenv import load_dotenv
from langchain_core.messages import AnyMessage, HumanMessage
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

# 加载 .env
load_dotenv()

# 初始化模型
llm = ChatOpenAI(
    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,
)

# 定义状态
class State(TypedDict):
    messages:Annotated[list[AnyMessage],add_messages]

# 定义节点
def chat_node(state:State)->dict:
    response=llm.invoke(state["messages"])
    return {"messages":[response]}

builder=StateGraph(State)
builder.add_node("chat_node",chat_node)
builder.add_edge(START,"chat_node")
builder.add_edge("chat_node",END)

graph=builder.compile()

input_data={
    "messages":[
        HumanMessage(content="介绍一下langGraph")
    ]
}
def messages_mode():
     """
     输出（message_chunk,metadata）
     逐token输出模型文本
     """
     print("实时文本输出：",end="",flush=True)
     for chunk,metadata in graph.stream(
         input_data,
         stream_mode="messages",
     ):
         print("\n ========收到一个chunk=========")
         print("chunk类型:",type(chunk))
         print("chunk内容:",repr(chunk.content))
         print("metadata:",metadata)

         if chunk.content:
             print(chunk.content,end="",flush=True)
     print("\n")
def update_mode():
    """节点执行完成后，一次打印节点名称和回复。"""
    for update in graph.stream(
        input_data,
        stream_mode="updates",
    ):
        for node_name, node_update in update.items():
            print(f"[{node_name} 执行完成]")
            messages = node_update.get("messages")
            if messages:
                print(messages[-1].content)

def values_mode():
    """
        每一步执行后的完整State快照，包括问题，回答，资料

    """
    for state in graph.stream(
        input_data,
        stream_mode="values"
    ):
        print("state类型：",type(state))
        print("state的keys",list(state.keys()))
        print("messages数量",len(state["messages"]))
        last_message=state["messages"][-1]
        print("最后一条消息类型：", type(last_message))
        print("最后一条消息内容：", repr(last_message.content))

if __name__ == "__main__":
    # messages_mode()
    # update_mode()
    values_mode()
