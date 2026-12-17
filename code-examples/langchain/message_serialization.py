from langchain.messages import SystemMessage

msg = SystemMessage(content="你是一个助手")  # msg是一个对象
msg.content # 使用.访问属性

# msg1是一个字典
msg1 = {
    "role": "system",
    "content": "你是一个助手",
}
msg["role"] # 使用方括号+key访问


# 对象-->字典
# 方法一：对象转换为字典实际上就是属性的读取
data = {
    "role": msg.role,
    "content": msg.content,
}
# 方法二：使用pydantic的model_dump()
data = msg.model_dump()
# 方法三：
from langchain_core.load import dumpd
data = dumpd(msg)

# 字典-->对象
from langchain_core.load import dumpd, load
new_msg = load(data)

# 对象-->json
#方法一：使用pydantic的model_dump_json
json_text = msg.model_dump_json()

# 字典-->json
#方法一： python中在字典和json比较像，可以使用json.dumps()把字典转化为json字符串
import json
json_text = json.dumps({"messages": msg1}, ensure_ascii=False)
