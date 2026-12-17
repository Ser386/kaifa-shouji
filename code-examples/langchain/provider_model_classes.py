import os

from langchain_openai import ChatOpenAI

model = ChatOpenAI(
    model="gpt-4o",
    temperature=0.2,
    max_tokens=2048,
    api_key=os.environ["OPENAI_API_KEY"],
    base_url="https://api.example.com/v1",
    timeout=30,
)

from langchain_google_genai import ChatGoogleGenerativeAI

model2 = ChatGoogleGenerativeAI(
    model="gemini-3.6-flash",
    temperature=0.2,
    max_output_tokens=2048,
)


agent = create_agent(
    model=model,
    tools=[],
)
