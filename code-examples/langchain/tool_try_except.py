from langchain_core.tools import tool

@tool
def get_weather(city: str) -> str:
    """查询指定城市的天气。"""
    try:
        # 模拟调用外部天气 API
        return f"{city} 今天晴，气温 20~28℃。"
    except TimeoutError:
        return f"查询 {city} 天气超时，请稍后重试。"
    except Exception as e:
        return f"查询 {city} 天气失败：{e}"
