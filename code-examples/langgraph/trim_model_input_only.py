
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langgraph.graph import MessagesState,StateGraph,START
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import HumanMessage
load_dotenv()

llm = ChatOpenAI(

    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,
)

def call_model(state:MessagesState)->dict:
    # 只取最近n条消息，生成一个新列表，不修改state["messages"]
    messages = state["messages"]
    recent_messages = messages[-3:] #从后往前的三条消息
    print(f"发送给 LLM 的消息：\n")
    for index, message in enumerate(recent_messages, start=1):
        print(f"  {index}. [{message.type}] {message.content}")

    response = llm.invoke(recent_messages)

    # 只追加最新回复，就历史保存在checkpoint中
    return {"messages":[response]}

builder=StateGraph(MessagesState)
builder.add_node("model",call_model)
builder.add_edge(START,"model")

graph=builder.compile()

if __name__ == "__main__":
    questions = [

        "用一句话介绍 LangGraph。",
        "MessagesState 如何追加消息？30字内请简答",
        "trim_messages 有什么用？30字内请简答",
        "怎样保留完整历史，同时限制发给模型的上下文？30字内请简答",
        "为什么要有多重状态，30字内请简答",
        "多重状态怎么实现的，30字内请简答？"
    ]
    conversation = builder.compile(checkpointer=InMemorySaver())
    config = {"configurable": {"thread_id": "demo2"}}

    for turn, question in enumerate(questions, start=1):
        # 使用同一个 thread_id，让 MessagesState 将新消息追加到历史。
        result = conversation.invoke(
            {"messages": [HumanMessage(content=question)], "max_tokens": 30},
            config=config,
        )
        print(f"[ai] {result['messages'][-1].content}\n")
