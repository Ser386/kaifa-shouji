from langchain.tools import tool, ToolRuntime
from langchain.messages import HumanMessage


@tool
def get_last_user_message(runtime: ToolRuntime) -> str:
    """获取最近一条用户消息。"""
    messages = runtime.state["messages"]

    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            return message.content

    return "没有找到用户消息"
