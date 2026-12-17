from langchain.tools import tool, ToolRuntime


@tool
def count_messages(runtime: ToolRuntime) -> str:
    messages = runtime.state["messages"]
    return f"当前共有 {len(messages)} 条消息"
