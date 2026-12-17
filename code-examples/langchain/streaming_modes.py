import os
from pathlib import Path

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI


@tool
def multiply(a: int, b: int) -> int:
    """计算两个整数的乘积。"""
    return a * b


load_dotenv(Path(__file__).with_name(".env"))

agent = create_agent(
    model=ChatOpenAI(
        model="deepseek-flash",
        base_url=os.environ["DEEPSEEK_URL"],
        api_key=os.environ["DEEPSEEK_API_KEY"],
    ),
    tools=[multiply],
    system_prompt="计算乘法时必须调用 multiply 工具。",
)

prompt = "计算 23 × 19"

# 1. values：每一步的完整状态
for state in agent.stream(
    {"messages": [{"role": "user", "content": prompt}]},
    stream_mode="values",
    version="v1",
):
    print(state["messages"][-1])

# 2. updates：每个节点更新了什么
for event in agent.stream(
    {"messages": [{"role": "user", "content": prompt}]},
    stream_mode="updates",
    version="v1",
):
    print(event)

# 3. messages：消息片段和元数据
for chunk, metadata in agent.stream(
    {"messages": [{"role": "user", "content": prompt}]},
    stream_mode="messages",
    version="v1",
):
    print(chunk, metadata)
