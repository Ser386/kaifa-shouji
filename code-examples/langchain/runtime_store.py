from langchain.tools import tool, ToolRuntime


@tool
def save_user_preference(
    preference_name: str,
    preference_value: str,
    runtime: ToolRuntime,
) -> str:
    """保存用户偏好到长期存储。"""
    if runtime.store is None:
        return "未配置 Store，无法保存"

    # namespace 是命名空间，key 是键
    runtime.store.put(
        ("user_preferences",),
        preference_name,
        {"value": preference_value},
    )

    return f"已保存偏好：{preference_name} = {preference_value}"
