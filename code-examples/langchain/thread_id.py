config = {
    "configurable": {
        "thread_id": "thread-001"
    }
}

agent.invoke(
    {"messages": [{"role": "user", "content": "我叫张三"}]},
    config=config,
)

agent.invoke(
    {"messages": [{"role": "user", "content": "我叫什么名字？"}]},
    config=config,
)
