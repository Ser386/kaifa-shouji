from typing import Annotated
from typing_extensions import TypedDict

from langchain_core.messages import AnyMessage, HumanMessage, AIMessage
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import interrupt, Command


class State(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]


def generate_node(state: State) -> dict:
    return {
        "messages": [
            AIMessage(content="建议明天下午三点开会。")
        ]
    }


def approve_node(state: State) -> dict:
    # 动态断点：暂停并等待人工审批
    decision = interrupt({
        "question": "是否批准这条内容？",
        "content": state["messages"][-1].content,
    })

    if decision == "approved":
        return {
            "messages": [
                AIMessage(content="已批准，内容发送成功。")
            ]
        }

    return {
        "messages": [
            AIMessage(content="已拒绝，内容没有发送。")
        ]
    }


builder = StateGraph(State)
builder.add_node("generate", generate_node)
builder.add_node("approve", approve_node)

builder.add_edge(START, "generate")
builder.add_edge("generate", "approve")
builder.add_edge("approve", END)

graph = builder.compile(
    checkpointer=MemorySaver()
)

config = {
    "configurable": {
        "thread_id": "approval-001"
    }
}

# 第一次流式执行：到 interrupt() 暂停
print("=== 第一次执行 ===")
for event in graph.stream(
    {
        "messages": [
            HumanMessage(content="生成会议通知")
        ]
    },
    config=config,
    stream_mode="updates",
):
    print(event)

# 查看暂停位置
state = graph.get_state(config)
print("暂停节点：", state.next)

# 人工批准后继续执行
print("\n=== 人工批准，继续执行 ===")
for event in graph.stream(
    Command(resume="approved"),
    config=config,
    stream_mode="updates",
):
    print(event)

# 查看最终结果
final_state = graph.get_state(config)
print("\n最终消息：")
for message in final_state.values["messages"]:
    print(f"[{message.type}] {message.content}")
