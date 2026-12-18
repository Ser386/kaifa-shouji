from langchain.mcp import MCPAdapter
from langchain.agents import create_agent

async def main():
    async with MCPAdapter(
        {
            "files": {
                "command": "python",
                "args": ["/path/to/file_server.py"],
            }
        }
    ) as adapter:
        tools = await adapter.list_tools() #获取可用工具

        agent = create_agent(
            model="openai:gpt-4o",
            tools=tools,
        )

        result = await agent.ainvoke(
            {"messages": [{"role": "user", "content": "读取 test.txt"}]}
        )

        print(result["messages"][-1].content)
