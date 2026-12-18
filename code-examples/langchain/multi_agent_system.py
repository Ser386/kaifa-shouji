import asyncio
import os
from pathlib import Path

from dotenv import load_dotenv
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_openai import ChatOpenAI


# ------------------------------
# 1. 定义子 Agent 可用的工具
# ------------------------------

@tool
def search_web(query: str) -> str:
    """搜索网络信息，返回简要结果。"""
    # 实际项目中可以替换成 Tavily、SerpAPI 等
    return f"搜索结果：关于「{query}」的相关资料摘要。"


@tool
def calculate(expression: str) -> str:
    """计算数学表达式，例如 12 * 8 + 3。"""
    try:
        # 仅用于演示；生产环境建议使用安全表达式解析器
        result = eval(expression, {"__builtins__": {}}, {})
        return f"计算结果：{expression} = {result}"
    except Exception as e:
        return f"计算失败：{e}"


@tool
def write_article(topic: str, material: str) -> str:
    """根据素材撰写一篇简短文章。"""
    return f"文章主题：{topic}\n\n基于以下素材撰写：\n{material}"


# ------------------------------
# 2. 创建多个子 Agent
# ------------------------------

load_dotenv(Path(__file__).resolve().with_name(".env"))
missing = [
    key for key in ("DEEPSEEK_URL", "DEEPSEEK_API_KEY") if not os.getenv(key)
]
if missing:
    raise ValueError("请在 .env 或环境变量中配置：" + ", ".join(missing))

model = ChatOpenAI(
    model="deepseek-flash",
    base_url=os.environ["DEEPSEEK_URL"],
    api_key=os.environ["DEEPSEEK_API_KEY"],
)

research_agent = create_agent(
    model=model,
    tools=[search_web],
    system_prompt=(
        "你是研究子 Agent。"
        "只负责根据用户任务搜索和整理资料，不要负责最终回答。"
        "输出要简洁、结构化。"
    ),
)

math_agent = create_agent(
    model=model,
    tools=[calculate],
    system_prompt=(
        "你是计算子 Agent。"
        "只负责数学计算，必须使用 calculate 工具，不要心算。"
        "返回计算过程和结果。"
    ),
)

writing_agent = create_agent(
    model=model,
    tools=[write_article],
    system_prompt=(
        "你是写作子 Agent。"
        "根据输入素材撰写简短文章，不要自行编造事实。"
    ),
)


# ------------------------------
# 3. 把每个子 Agent 包装成主 Agent 可调用的工具
# ------------------------------

@tool
async def call_research_agent(task: str) -> str:
    """调用研究子 Agent，用于搜索和整理资料。输入应为明确的研究任务。"""
    result = await research_agent.ainvoke(
        {
            "messages": [
                {
                    "role": "user",
                    "content": task,
                }
            ]
        }
    )
    return result["messages"][-1].content


@tool
async def call_math_agent(task: str) -> str:
    """调用计算子 Agent，用于数学计算。输入应包含完整表达式。"""
    result = await math_agent.ainvoke(
        {
            "messages": [
                {
                    "role": "user",
                    "content": task,
                }
            ]
        }
    )
    return result["messages"][-1].content


@tool
async def call_writing_agent(topic: str, material: str) -> str:
    """调用写作子 Agent，根据主题和素材生成文章。"""
    result = await writing_agent.ainvoke(
        {
            "messages": [
                {
                    "role": "user",
                    "content": f"主题：{topic}\n素材：{material}",
                }
            ]
        }
    )
    return result["messages"][-1].content


# ------------------------------
# 4. 创建主 Agent
# ------------------------------

main_agent = create_agent(
    model=model,
    tools=[
        call_research_agent,
        call_math_agent,
        call_writing_agent,
    ],
    system_prompt=(
        "你是主 Agent，负责调度多个子 Agent。\n"
        "1. 先理解用户任务，判断需要调用哪个子 Agent；\n"
        "2. 研究类任务调用 call_research_agent；\n"
        "3. 数学计算任务调用 call_math_agent；\n"
        "4. 写作任务调用 call_writing_agent；\n"
        "5. 子 Agent 返回结果后，由你整合并给出最终回答。\n"
        "不要让子 Agent 直接面向用户，最终答案由你统一输出。"
    ),
)


# ------------------------------
# 5. 运行
# ------------------------------

async def main():
    user_input = (
        "帮我查一下 LangChain 多 Agent 的核心概念，"
        "然后计算 128 * 6，最后写一段 100 字左右的介绍。"
    )

    result = await main_agent.ainvoke(
        {
            "messages": [
                {
                    "role": "user",
                    "content": user_input,
                }
            ]
        }
    )

    print("=" * 60)
    print(result["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
