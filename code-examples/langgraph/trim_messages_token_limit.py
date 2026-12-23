

from dotenv import load_dotenv
import os
from langchain_core.messages import HumanMessage,trim_messages
from langchain_core.messages.utils import count_tokens_approximately
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import MessagesState,START,END,StateGraph
from  langchain_openai import ChatOpenAI

load_dotenv()

llm=ChatOpenAI(

    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,

)

class trimMessageState(MessagesState):
    max_tokens:int

def trim_node(state:trimMessageState)->dict:
    """按照token数量裁剪传给模型的消息"""
    messages = state["messages"]
    max_tokens = state["max_tokens"]
    trimmed_messages = trim_messages(
        messages,
        max_tokens=max_tokens,
        strategy ="last", #策略：last优先保留最新消息，从后往前裁剪
        token_counter=count_tokens_approximately,
        allow_partial=True, # 允许按文本拆分边界保留一部分消息
        include_system=True,#尽量保留系统消息
        start_on="human", # 裁剪后从用户消息开始
    )
    if not trimmed_messages:
        raise ValueError("裁剪后没有可发送给模型的消息，请检查 messages 和 max_tokens。")

    original_content = {message.id: message.content for message in messages}
    print("发送给模型的消息")
    for index, message in enumerate(trimmed_messages, start=1):
        status = "保留片段" if message.content != original_content[message.id] else "保留整条"
        print(f"  {index}. [{message.type}][{status}] {message.content}")

    response = llm.invoke(trimmed_messages)
    # 把模型回复追加到messages中
    return {"messages":[response]}

builder=StateGraph(trimMessageState)
builder.add_node("trim_node",trim_node)

builder.add_edge(START, "trim_node")
builder.add_edge("trim_node", END)

graph=builder.compile()

if __name__ == "__main__":
    questions = [
        (
            "背景：我在学习 LangGraph，已经练习了顺序节点、条件分支、并行状态更新、"
            "消息历史和上下文裁剪，希望接下来能把这些知识用到一个小项目里。"
            "我打算做一个能连续对话的学习助手，先实现基本的消息管理，再添加搜索工具和状态可视化。\n"
            "用一句话介绍 LangGraph。"
        ),
        "MessagesState 如何追加消息？请简答，尽量在50字以内。",
        "trim_messages 有什么用？请简答，尽量在50字以内。",
        "怎样保留完整历史，同时限制发给模型的上下文？请简答，尽量在50字以内。",
    ]
    conversation = builder.compile(checkpointer=InMemorySaver())
    config = {"configurable": {"thread_id": "demo2"}}

    for turn, question in enumerate(questions, start=1):
        print(f"\n第 {turn} 轮")
        print(f"[human] {question}")
        # 使用同一个 thread_id，让 MessagesState 将新消息追加到历史。
        result = conversation.invoke(
            {"messages": [HumanMessage(content=question)], "max_tokens": 30},
            config=config,
        )
        print(f"[ai] {result['messages'][-1].content}")
