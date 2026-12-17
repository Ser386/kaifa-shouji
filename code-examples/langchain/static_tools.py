from langchain.agents import create_agent
from langchain.tools import tool

@tool
def get_weather(city: str) -> str:
    """查询指定城市的模拟天气。"""
    return f"{city}：晴，25℃（模拟数据）。"

agent = create_agent(model=model, tools=[get_weather])
