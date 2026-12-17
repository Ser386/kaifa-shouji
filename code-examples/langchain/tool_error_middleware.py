from langgraph.types import ToolRequest, ToolResponse
from langgraph.wrappers import wrap_tool_call


@wrap_tool_call
def handle_tool_error(request: ToolRequest, handler) -> ToolResponse:
    """统一处理工具调用异常。"""
    try:
        return handler(request)
    except TimeoutError as e:
        # 可以返回错误消息，让模型继续决策
        return ToolResponse(
            content=f"工具调用超时：{e}，请稍后重试或更换工具。"
        )
    except PermissionError as e:
        return ToolResponse(
            content=f"工具调用失败：权限不足，{e}"
        )
    except Exception as e:
        return ToolResponse(
            content=f"工具调用发生未知错误：{e}"
        )
