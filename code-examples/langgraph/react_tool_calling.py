import json
import os

import httpx
from dotenv import load_dotenv
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from openai import APIConnectionError

load_dotenv()


@tool
def search_web(query: str) -> str:
    """使用 Tavily 搜索公开网页，返回包含标题、来源链接和摘要的 JSON 结果。"""
    query = query.strip()
    if not query:
        return "搜索关键词不能为空。"

    api_key = os.getenv("TAVILY_API_KEY", "").strip()
    if not api_key:
        return "未配置 TAVILY_API_KEY，无法使用 Tavily 搜索。"

    try:
        response = httpx.post(
            "https://api.tavily.com/search",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"query": query, "search_depth": "basic", "max_results": 5},
            timeout=15.0,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        return f"Tavily 搜索失败（HTTP {exc.response.status_code}）。"
    except httpx.RequestError:
        return "Tavily 搜索失败，请求超时或无法连接。"

    try:
        results = response.json()["results"]
    except (ValueError, KeyError, TypeError):
        return "Tavily 返回了无法读取的搜索结果。"

    if not isinstance(results, list):
        return "Tavily 返回了无法读取的搜索结果。"

    return json.dumps(results, ensure_ascii=False)


@tool
def get_weather(city: str) -> str:
    """返回指定城市的模拟天气，用于演示工具调用。"""
    return f"{city}的模拟天气：晴天，温度 20 度，湿度 50%"


@tool
def add_num(a: int, b: int) -> int:
    """计算两个整数的和。"""
    return a + b


tools = [search_web, get_weather, add_num]

llm = ChatOpenAI(
    model=os.getenv("DEEPSEEK_MODEL"),
    openai_api_key=os.getenv("DEEPSEEK_API_KEY"),
    openai_api_base=os.getenv("DEEPSEEK_URL"),
    temperature=0,
)
llm_with_tools = llm.bind_tools(tools)


def agent_node(state: MessagesState) -> dict:
    response = llm_with_tools.invoke(state["messages"])
    return {"messages": [response]}


builder = StateGraph(MessagesState)
builder.add_node("agent", agent_node)
builder.add_node("tools", ToolNode(tools))

builder.add_edge(START, "agent")

# 模型请求工具时执行工具，否则结束。
builder.add_conditional_edges(
    "agent",
    tools_condition,
    {"tools": "tools", END: END},
)
builder.add_edge("tools", "agent")
graph = builder.compile()


if __name__ == "__main__":
    question = HumanMessage(content="请查询武汉的模拟天气，并计算 32987 + 9782。")
    try:
        result = graph.invoke({"messages": [question]})
    except APIConnectionError:
        raise SystemExit("无法连接 DeepSeek API，请检查网络、代理和 DEEPSEEK_URL。") from None

    for message in result["messages"]:
        content = message.content or "(工具调用)"
        print(f"[{message.type}]: {content}")
