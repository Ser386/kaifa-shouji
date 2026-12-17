import os

from langchain.agents import create_agent
from langchain.tools import tool, ToolRuntime
from langchain_openai import ChatOpenAI
from langgraph.store.memory import InMemoryStore


@tool
def save_user_info(
    user_id: str,
    name: str,
    age: int,
    email: str,
    runtime: ToolRuntime,
) -> str:
    """保存用户信息到长期记忆。"""
    runtime.store.put(
        ("users",),
        user_id,
        {
            "name": name,
            "age": age,
            "email": email,
        },
    )
    return f"已保存用户 {user_id} 的信息"


@tool
def get_user_info(user_id: str, runtime: ToolRuntime) -> str:
    """从长期记忆中读取用户信息。"""
    item = runtime.store.get(("users",), user_id)

    if item is None:
        return "未找到该用户"

    return str(item.value)


store = InMemoryStore()

agent = create_agent(
    model=ChatOpenAI(
        model="gpt-4o-mini",
        api_key=os.environ["OPENAI_API_KEY"],
    ),
    tools=[save_user_info, get_user_info],
    store=store,
)

# 第一次会话：保存
agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "保存用户：user_id=abc123，name=Foo，age=25，email=foo@example.com",
            }
        ]
    }
)

# 第二次会话：读取 没有传config，和第一次对话是不同的thread_id
result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "查询用户 abc123 的信息",
            }
        ]
    }
)

print(result["messages"][-1].content)
