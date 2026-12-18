@tool
def get_expense_policy() -> str:
    """读取演示报销规则；只读查询，无需人工审批。"""
    return "演示规则：单笔报销不超过 1000 元；所有模拟提交都需人工审批。"


@tool
def submit_expense(employee: str, amount: float, purpose: str) -> dict:
    """模拟提交报销；需要姓名、金额（元）和用途，执行前必须人工审批。"""
    if not 0 < amount <= 1000:
        raise ValueError("演示报销金额须大于 0 且不超过 1000 元。")
    # 工具函数执行才代表提交完成；审批界面出现时，这里还没有执行。
    # 只返回演示凭证，不会调用真实报销系统。
    return {
        "status": "simulated_submitted",
        "employee": employee,
        "amount": amount,
        "purpose": purpose,
    }


def build_agent(model=None, *, standalone: bool = True):
    if model is None:
        load_dotenv(Path(__file__).with_name(".env"))
        model = ChatOpenAI(
            model="deepseek-flash",
            base_url=os.environ["DEEPSEEK_URL"],
            api_key=os.environ["DEEPSEEK_API_KEY"],
        )
    return create_agent(
        model=model,
        tools=[get_expense_policy, submit_expense],
        middleware=[
            HumanInTheLoopMiddleware(
                interrupt_on={
                    "get_expense_policy": False,
                    "submit_expense": {"allowed_decisions": ["approve", "edit", "reject"]},
                },
                # Agent Chat UI 的 action_requests/review_configs 审批面板使用批量协议。
                interrupt_mode="batched",
                description_prefix="请审核这次模拟报销的姓名、金额与用途：",
            )
        ],
        checkpointer=InMemorySaver() if standalone else None,
        system_prompt=(
            "你是人工审批学习助手，请用中文简短回答。所有报销操作都是模拟练习。"
            "用户要求提交报销时，先查询规则，再用 submit_expense 提交用户提供的参数。"
            "信息不全时先询问。调用工具前不要声称已经提交成功。"
            "工具成功后按其实际返回值说明结果；若人工修改参数，以修改后的执行结果为准。"
            "如果人工拒绝，明确告知未提交，不要再次尝试提交，等待用户新的请求。"
        ),
    )
