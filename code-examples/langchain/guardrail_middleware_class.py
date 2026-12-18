from collections.abc import Callable
from typing import Any

from langchain.agents import create_agent
from langchain.agents.middleware import (
    AgentMiddleware,
    AgentState,
    ModelRequest,
    ModelResponse,
)
from langchain.messages import ToolMessage
from langchain.tools.tool_node import ToolCallRequest
from langgraph.runtime import Runtime
from langgraph.types import Command


class DemoMiddleware(AgentMiddleware):
    """演示：一个类实现多个钩子。"""

    def before_model(
        self,
        state: AgentState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """每次调用模型前执行。"""
        print(f"[before_model] 消息数量：{len(state['messages'])}")
        return None

    def after_model(
        self,
        state: AgentState,
        runtime: Runtime,
    ) -> dict[str, Any] | None:
        """每次模型返回后执行。"""
        last_message = state["messages"][-1]
        print(f"[after_model] 模型返回：{last_message.content}")
        return None

    def wrap_model_call(
        self,
        request: ModelRequest,
        handler: Callable[[ModelRequest], ModelResponse],
    ) -> ModelResponse:
        """包裹模型调用，可以修改请求、重试或短路。"""
        print("[wrap_model_call] 准备调用模型")

        response = handler(request)

        print("[wrap_model_call] 模型调用完成")
        return response

    def wrap_tool_call(
        self,
        request: ToolCallRequest,
        handler: Callable[[ToolCallRequest], ToolMessage | Command],
    ) -> ToolMessage | Command:
        """包裹工具调用，可以监控、修改或重试工具。"""
        tool_name = request.tool_call["name"]
        print(f"[wrap_tool_call] 开始调用工具：{tool_name}")

        result = handler(request)

        print(f"[wrap_tool_call] 工具执行完成：{tool_name}")
        return result


def get_demo_contact() -> str:
    """示例工具。"""
    return "联系人：Alice，邮箱：alice@example.com"


agent = create_agent(
    model="openai:gpt-4o-mini",
    tools=[get_demo_contact],
    middleware=[
        DemoMiddleware(),
    ],
    system_prompt="你是一个学习助手，请用中文简短回答。",
)
