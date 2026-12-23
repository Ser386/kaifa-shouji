from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph


LEFT_RESULT = "来自左节点"
RIGHT_RESULT = "来自右节点"
RESULT_ORDER = {RIGHT_RESULT: 0, LEFT_RESULT: 1}


def merge_sorted_results(current: list[str], update: list[str]) -> list[str]:
    return sorted(
        current + update,
        key=lambda item: (RESULT_ORDER.get(item, len(RESULT_ORDER)), item),
    )


class DemoState(TypedDict):
    results: Annotated[list[str], merge_sorted_results]


def left_node(_state: DemoState) -> dict:
    return {"results": [LEFT_RESULT]}


def right_node(_state: DemoState) -> dict:
    return {"results": [RIGHT_RESULT]}


builder = StateGraph(DemoState)
builder.add_node("left", left_node)
builder.add_node("right", right_node)
builder.add_edge(START, "left")
builder.add_edge(START, "right")
builder.add_edge("left", END)
builder.add_edge("right", END)
graph = builder.compile()


if __name__ == "__main__":
    # 两个节点在同一步写入 results，reducer 合并列表后按优先级排序。
    result = graph.invoke({"results": []})
    print(result)
==================================
输出：
{'results': ['来自右节点', '来自左节点']}
