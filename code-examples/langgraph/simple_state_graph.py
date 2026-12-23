from langgraph.graph import StateGraph,START,END
from pathlib import Path
from typing import TypedDict

#state类型定义，继承TypeDict
class SimpleState(TypedDict):
    message:str
    processed:bool
#节点1
def greed_node(state:SimpleState)->dict:
    print(f"[greed_node] 收到消息：{state['message']}")
    return {"message":f"你好！{state['message']}"}
#节点2
def process_node(state:SimpleState)->dict:
    print(f"[process_node] 处理消息：{state['message']}")
    return {"processed":True}

# 构建图 传入类型定义
builder=StateGraph(SimpleState)

#添加节点
builder.add_node("greet",greed_node)
builder.add_node("process",process_node)

# 添加边
builder.add_edge(START,"greet")
builder.add_edge("greet","process")
builder.add_edge("process",END)

# 编译图
graph=builder.compile()

result=graph.invoke({
    "message":"世界",
    "processed":False
})
print(f"\n结果：{result}")
