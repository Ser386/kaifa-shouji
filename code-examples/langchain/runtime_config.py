from langchain.tools import tool, ToolRuntime


@tool
def show_runtime_config(runtime: ToolRuntime) -> str:
    """查看当前工具执行的运行配置。"""
    config = runtime.config

    # 常见字段
    tags = config.get("tags", [])
    metadata = config.get("metadata", {})
    configurable = config.get("configurable", {})

    return (
        f"tags: {tags}\n"
        f"metadata: {metadata}\n"
        f"configurable: {configurable}"
    )
