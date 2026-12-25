import json
import os
from openai import OpenAI
from dotenv import load_dotenv
load_dotenv()
# 调用工具需要通过代码的方式进行调用,通过自定义函数的方式实现调用
MODEL = "qwen-plus"
# 定义工具实现函数
def get_weather(location: str, unit: str = "celsius") -> str:
    # 模拟天气数据库
    mock_db = {"北京": {"celsius": 28, "condition": "晴", "humidity": 40},
        "上海": {"celsius": 31, "condition": "多云", "humidity": 65},
        "杭州": {"celsius": 30, "condition": "小雨", "humidity": 75},
        "深圳": {"celsius": 33, "condition": "雷阵雨", "humidity": 80}}
    city = location.replace("市", "")
    if city not in mock_db:
        return f"抱歉，暂不支持查询「{location}」的天气。"
    data = mock_db[city]
    temp = data["celsius"]
    if unit == "fahrenheit":
        temp = temp * 9 / 5 + 32
        return f"{location}当前{data['condition']}，气温 {temp:.1f} 华氏度，湿度 {data['humidity']}%"
    return f"{location}当前{data['condition']}，气温 {temp} 摄氏度，湿度 {data['humidity']}%"
def calculator(calc_type: str, a: float, b: float) -> str:
    if calc_type == "add":          # 加法
        result = a + b
        symbol = "+"
    elif calc_type == "subtract":   # 减法
        result = a - b
        symbol = "-"
    elif calc_type == "multiply":   # 乘法
        result = a * b
        symbol = "×"
    elif calc_type == "divide":     # 除法
        if b == 0:
            return "错误：除数不能为 0"
        result = a / b
        symbol = "÷"
    else:
        return f"错误：不支持的运算类型「{calc_type}」，仅支持 add/subtract/multiply/divide"
    return f"{a} {symbol} {b} = {result}"
# 本地函数注册表：工具名 -> 真正的 Python 函数
TOOL_REGISTRY = {
    "get_weather": get_weather,
    "calculator": calculator,
}
# ============================================================
# 3. 以 JSON Schema 形式向模型描述工具（模型只看得见这份描述）
# ============================================================
tools = [
    {
        "type": "function",
        "function": {
            "name": "get_weather",
            "description": "查询指定城市的当前天气，包括天气状况、气温和湿度",
            "parameters": {
                "type": "object",
                "properties": {
                    "location": {
                        "type": "string",
                        "description": "城市名，例如：北京、上海",
                    },
                    "unit": {
                        "type": "string",
                        "enum": ["celsius", "fahrenheit"], #枚举值
                        "description": "温度单位，默认摄氏度 celsius",
                    },
                },
                "required": ["location"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculator",
            "description": "对两个数字进行加、减、乘、除运算",
            "parameters": {
                "type": "object",
                "properties": {
                    "calc_type": {
                        "type": "string",
                        "enum": ["add", "subtract", "multiply", "divide"],
                        "description": "运算类型：add=加法, subtract=减法, multiply=乘法, divide=除法",
                    },
                    "a": {
                        "type": "number",
                        "description": "第一个数字（左操作数）",
                    },
                    "b": {
                        "type": "number",
                        "description": "第二个数字（右操作数）",
                    },
                },
                "required": ["calc_type", "a", "b"],
            },
        },
    },
]

# ============================================================
# 4. 核心对话循环：模型请求工具 -> 执行 -> 回传 -> 生成答案
# ============================================================
def chat_with_tools(user_question: str, max_rounds: int = 5) -> str:
    """带工具调用能力的对话主循环。
    max_rounds 限制工具调用轮数，防止异常情况下无限循环。"""
    messages = [
        {"role": "system", "content": "你是一个乐于助人的助手，可以查询天气和进行数学计算。"},
        {"role": "user", "content": user_question}]
    client = OpenAI(
        api_key=os.getenv("bailian_api_key"),  # 从环境变量读取百炼 API Key
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1")

    for round_no in range(1, max_rounds + 1):
        print(f"\n---------- 第 {round_no} 轮 ----------")
        # (1) 把当前对话历史 + 工具描述发给模型
        response = client.chat.completions.create(
            model=MODEL,
            messages=messages,
            tools=tools
            # tool_choice="auto"   是默认值：模型自行决定是否调用工具
            )      # 告诉模型有哪些工具可用
        msg = response.choices[0].message
        # (2) 判断模型是否请求调用工具
        if not msg.tool_calls:
            # 模型没有调用工具，直接返回最终答案，循环结束
            print(f"[模型直接回答] {msg.content}")
            return msg.content
        # 注意：assistant 消息（含 tool_calls）必须先加入历史，后面的 tool 消息才能正确对应上
        messages.append(msg) # tool_call msg
        # (3) 逐个执行模型请求的工具调用（可能一次请求多个）
        for tool_call in msg.tool_calls:
            func_name = tool_call.function.name
            # 模型给出的参数是 JSON 字符串，需要解析成 dict
            func_args = json.loads(tool_call.function.arguments) # dict
            print(f"[模型请求调用] {func_name}({func_args})")
            # 从注册表中查找并执行本地函数
            func = TOOL_REGISTRY.get(func_name)
            if func is None:
                result = f"错误：未知工具 {func_name}"
            else:
                try:
                    result = func(**func_args) # **解包
                except Exception as e:
                    # 工具执行出错也要回传，让模型知道失败原因
                    result = f"工具执行出错: {e}"
            print(f"[工具执行结果] {result}")
            # (4) 以 role="tool" 把结果回传，tool_call_id 用于对应
            messages.append({ #function response message
                "role": "tool",
                "tool_call_id": tool_call.id,
                "content": result,   # content 必须是字符串
            })
        # 回到循环开头：模型拿到工具结果后，要么继续调用工具，要么生成答案
    return "（已达到最大工具调用轮数）"


# ============================================================
# 5. 主程序：三个典型场景演示
# ============================================================
if __name__ == "__main__":
    # 启动前检查环境变量，给出友好提示
    if not os.getenv("bailian_api_key"):
        raise SystemExit("请先设置环境变量 bailian_api_key，例如：set bailian_api_key=sk-xxx")

    print("=" * 60)
    print("场景 1：单工具调用（天气查询）")
    print("=" * 60)
    chat_with_tools("杭州今天天气怎么样？")

    print("\n" + "=" * 60)
    print("场景 2：多轮工具调用（复合算式 (125+375)/4 需先加后除）")
    print("=" * 60)
    chat_with_tools("帮我算一下 (125 + 375) / 4 是多少")

    print("\n" + "=" * 60)
    print("场景 3：连续多工具调用 + 综合（查天气、算温差、算水量）")
    print("=" * 60)
    chat_with_tools(
        "上海和杭州现在多少度？两地温差是多少摄氏度？"
        "另外，如果我每天喝 8 杯水，一杯 250 毫升，一周总共喝多少毫升？"
    )
