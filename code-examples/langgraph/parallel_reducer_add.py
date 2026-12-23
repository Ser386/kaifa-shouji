from operator import add
from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph


class DemoState(TypedDict):
    # results 这个字段的类型是 list[str]，并且附带了一个元数据 add
    # add 会被识别为这个字段的 Reducer，
    results: Annotated[list[str], add]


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
    # 两个节点在同一步写入 results，reducer 会拼接它们返回的列表。
    result = graph.invoke({"results": []})
    print(result)
==================================
输出：
{'results': ['来自左节点', '来自右节点']}
