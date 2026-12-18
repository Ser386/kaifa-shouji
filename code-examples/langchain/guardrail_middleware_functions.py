from typing import Any

from langchain.agents import create_agent
from langchain.agents.middleware import (
    AgentState,
    after_model,
    before_model,
)
from langgraph.runtime import Runtime


@before_model
def log_before_model(
    state: AgentState,
    runtime: Runtime,
) -> dict[str, Any] | None:
    """每次调用模型前执行。"""
    print(f"[before_model] 当前消息数：{len(state['messages'])}")
    return None


@after_model
def log_after_model(
    state: AgentState,
    runtime: Runtime,
) -> dict[str, Any] | None:
    """每次模型返回后执行。"""
    last_message = state["messages"][-1]
    print(f"[after_model] 模型返回：{last_message.content}")
    return None


def get_demo_contact() -> str:
    """示例工具。"""
    return "联系人：Alice，邮箱：alice@example.com"


agent = create_agent(
    model="openai:gpt-4o-mini",
    tools=[get_demo_contact],
    middleware=[
        log_before_model,
        log_after_model,
    ],
    system_prompt="你是一个学习助手，请用中文简短回答。",
)


result = agent.invoke(
    {
        "messages": [
            {
                "role": "user",
                "content": "帮我查一下演示联系人",
            }
        ]
    }
)

print(result["messages"][-1].content)
