from langchain.chat_models import init_chat_model

model = init_chat_model(
    model="google_genai:gemini-3.6-flash",
    temperature=0.2,
    max_tokens=2048,
)

agent = create_agent(
    model=model,
    tools=[],
)
