"""对话太长，使用摘要的写法"""
import os
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langgraph.graph import MessagesState,StateGraph,START,END
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import (
    HumanMessage,
    BaseMessage,
    SystemMessage,
    RemoveMessage

)
from typing import Annotated
from typing_extensions import TypedDict
from langgraph.checkpoint.memory import MemorySaver
load_dotenv()

llm = ChatOpenAI(

    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,
)
class State(MessagesState):
    summary:str
#触发摘要的消息条数
SUMMARY_TRIGGER=4
#最近保留多少条原始消息
KEEP_RECENT=2

# 判断是否需要进行摘要
def should_summmary(state:State)->bool:
    return len(state["messages"])>SUMMARY_TRIGGER

def summarize_coversation(state:State):
    """
    1. 取出需要压缩的旧消息
    2. 调用模型生成/更新摘要
    3. 返回 RemoveMessage 删除旧消息
    """

    existing_summary=state.get("summary","")
    messages=state["messages"]

    #保留最近的keep_recent条，其他的进入摘要
    old_messages = messages[:-KEEP_RECENT]

    # 把旧消息转成文本，避免直接把复杂对象塞给prompt
    conversation_text=[]
    for msg in old_messages:
        role=msg.type
        content=msg.content
        if isinstance(content,list):
            content= " ".join(  #两段文本之间使用空格进行连接
                part.get("text","") #取出 `text` 字段，没有就返回空字符串 `""`
                for part in content
                if isinstance(part,dict) and part.get("type")=="text"
            )
        conversation_text.append(f"{role}:{content}")
    summary_prompt=f"""
        你是对话摘要助手。请把下面的历史对话压缩成简洁但信息完整的摘要。

        已有摘要：
        {existing_summary or "无"}

        需要压缩的历史对话：
        {chr(10).join(conversation_text)}

        要求：
        1. 保留用户的关键需求、已确认的事实、重要参数和结论。
        2. 不要遗漏尚未解决的问题。
        3. 输出新的完整摘要，不要只输出增量。

    """

    summary_response =llm.invoke([HumanMessage(content=summary_prompt)])
    new_summary = summary_response.content

    #为每条消息生成RemoveMessage
    delete_messages =[RemoveMessage(id=msg.id) for msg in old_messages]

    # summary写入State messages中的旧消息被删除
    return{
        "summary":new_summary,
        "messages":delete_messages #返回更新状态
    }
def call_model(state:State):
    """
    调用模型时，把摘要作为 SystemMessage 注入。
    注意：摘要不是普通聊天消息，而是放在系统提示里
    """
    #从当前状态 `state` 中取出 `summary` 字段；如果没有这个字段，就使用默认值空字符串 `""`
    summary =state.get("summary","")
    system_messages=SystemMessage(
        content=(
            "你说一个helpful 助手\n"
          +  f"以下是之前的对话摘要：\n{summary}"
            if summary
            else "暂无历史摘要"
        )
    )
    messages =[system_messages]+state["messages"]
    response =llm.invoke(messages)

    # 追加新的回复
    return {"messages":[response]}

# 路由选择
def route_after_model(state:State):
    if should_summmary(state):
        return "summarize_conversation"
    return END

builder =StateGraph(State)
builder.add_node("call_model",call_model)
builder.add_node("summarize_conversation",summarize_coversation)
builder.add_edge(START,"call_model")
builder.add_conditional_edges(
    "call_model",
    route_after_model,
    {
        "summarize_conversation":"summarize_conversation",
        END:END
    }
)
builder.add_edge("summarize_conversation",END)
graph = builder.compile(checkpointer=MemorySaver())


if __name__ == "__main__":
    questions = [
        "我在用 LangGraph 做一个叫“青禾”的客服助手。每次回答最多 80 字，无法确认时转人工。请记住这三点。",
        "如果需要隔离不同用户的对话历史，thread_id 应该怎么设置？请简答。",
        "消息超过 4 条时，我想总结旧消息并保留最近 2 条。摘要应该记录哪些内容？",
        "回顾一下，我最初给客服助手定的名称、字数限制和转人工条件分别是什么？",
        "如果我后来放宽了回复字数限制，更新摘要时该如何处理新旧要求？",
        "我们还没有改变原要求。请用一句话复述客服助手的名称、字数限制和转人工条件。",
    ]
    config = {"configurable": {"thread_id": "user-001"}}
    previous_summary = ""

    for question in questions:
        print(f"[用户] {question}")
        result = graph.invoke(
            {"messages": [HumanMessage(content=question)]},
            config=config,
        )
        print(f"[助手] {result['messages'][-1].content}")

        summary = result.get("summary", "")
        if summary and summary != previous_summary:
            print(f"[更新摘要] {summary}")
            print(f"[保留原始消息] {len(result['messages'])} 条")
            previous_summary = summary
        print()
