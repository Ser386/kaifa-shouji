from typing import TypedDict

from langgraph.graph import END, START, StateGraph


class DemoState(TypedDict):
    results: list[str]


def left_node(_state: DemoState) -> dict:
    return {"results": ["来自左节点"]}


def right_node(_state: DemoState) -> dict:
    return {"results": ["来自右节点"]}


builder = StateGraph(DemoState)
builder.add_node("left", left_node)
builder.add_node("right", right_node)
builder.add_edge(START, "left")
builder.add_edge(START, "right")
builder.add_edge("left", END)
builder.add_edge("right", END)
graph = builder.compile()


if __name__ == "__main__":
    # 两个节点在同一步写入 results。字段没有 reducer，调用会抛出 InvalidUpdateError。
    graph.invoke({"results": []})
==================================================
line 62, in update
    raise InvalidUpdateError(msg)
langgraph.errors.InvalidUpdateError: At key 'results': Can receive only one value per step. Use an Annotated key to handle multiple values.
