from dataclasses import dataclass

from langchain.agents import create_agent
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.runtime import Runtime


# 1. 定义上下文结构
@dataclass
class Context:
    user_id: str
    role: str = "user"


# 2. 工具中读取 runtime.context
@tool
def get_user_info(runtime: Runtime[Context]) -> str:
    """获取当前用户信息。"""
    ctx = runtime.context

    return f"当前用户 ID：{ctx.user_id}，角色：{ctx.role}"


# 3. 创建 Agent 时声明 context_schema
agent = create_agent(
    model="google_genai:gemini-3.6-flash",
    tools=[get_user_info],
    context_schema=Context,
    checkpointer=InMemorySaver(),
)


# 4. 调用时传入 context
result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "帮我查一下当前用户信息",
            }
        ]
    },
    config={
        "configurable": {
            "thread_id": "thread-001",
        }
    },
    context=Context(
        user_id="user-123",
        role="admin",
    ),
)

print(result["messages"][-1].content)
