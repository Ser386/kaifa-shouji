from langchain_mcp_adapters.client import MultiServerMCPClient
from langchain.agents import create_agent

async def main():
    client = MultiServerMCPClient(
        {
            "files": {
                "command": "python",
                "args": ["/path/to/file_server.py"],
                "transport": "stdio",
            },
            "tavily": {
                "url": "https://mcp.tavily.com/mcp/",
                "transport": "streamable_http",
                "headers": {
                    "Authorization": "Bearer YOUR_TOKEN"
                },
            },
        }
    )

    # 从所有 MCP Server 加载工具
    tools = await client.get_tools()

    agent = create_agent(
        model="openai:gpt-4o",
        tools=tools,
    )

    result = await agent.ainvoke(
        {"messages": [{"role": "user", "content": "读取 test.txt 并搜索一下 LangChain MCP"}]}
    )

    print(result["messages"][-1].content)
