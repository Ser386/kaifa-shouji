from dataclasses import dataclass
from langchain.agents.middleware import wrap_model_call

@dataclass(frozen=True)
class WeatherContext:
    can_view_alerts: bool = False

@wrap_model_call
def select_tools(request, handler):
    context = request.runtime.context
    allowed = context is not None and context.can_view_alerts

    visible_tools = [
        item for item in request.tools
        if item.name != "get_weather_alerts" or allowed
    ]
    return handler(request.override(tools=visible_tools))

agent = create_agent(
    model=model,
    tools=[get_weather, get_weather_alerts],
    middleware=[select_tools], #添加中间件
    context_schema=WeatherContext,
)

result = agent.invoke(
    {"messages": [{"role": "user", "content": "北京有天气预警吗？"}]},
    context=WeatherContext(can_view_alerts=False),
)
