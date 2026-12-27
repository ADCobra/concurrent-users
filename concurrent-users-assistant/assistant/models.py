"""Picks the model. Everything else in the service is the same for every provider."""

from typing import Any

from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.runnables import RunnableLambda

from .schemas import Question, Questions, Score, Scorecard

PROVIDERS = {"anthropic": "Anthropic", "openai": "OpenAI", "google_genai": "Google"}
# Includes what a model spends on thinking, so a low limit can leave no room for the answer.
MAX_TOKENS = 16_000


def load_model(name: str) -> BaseChatModel:
    """@param name is "provider:model", or "demo"."""
    if name == "demo":
        return DemoModel()
    provider, _, model = name.partition(":")
    if provider not in PROVIDERS or not model:
        raise SystemExit(f'MODEL has to be "demo" or start with one of: {", ".join(PROVIDERS)}. It is "{name}".')
    return init_chat_model(model, model_provider=provider, max_tokens=MAX_TOKENS, timeout=90, max_retries=2)


def describe_model(name: str) -> str:
    """What the host sees before anything is sent."""
    if name == "demo":
        return "a demo that makes up its answers"
    provider, _, model = name.partition(":")
    return f"{PROVIDERS[provider]} ({model})"


class DemoModel(BaseChatModel):
    """Stands in for a real model, for trying the screens without a key. It doesn't read the code."""

    @property
    def _llm_type(self) -> str:
        return "demo"

    def _generate(self, messages: Any, stop: Any = None, run_manager: Any = None, **kwargs: Any) -> ChatResult:
        return ChatResult(generations=[ChatGeneration(message=AIMessage("This is a demo."))])

    def bind_tools(self, tools: Any, **kwargs: Any) -> "DemoModel":
        return self

    def with_structured_output(self, schema: Any, **kwargs: Any) -> RunnableLambda:
        def answer(messages: Any) -> dict:
            line = _first_line_of_code(messages[-1].text)
            if schema is Questions:
                texts = [
                    (
                        "What does this line do, and what would happen without it?",
                        "Shows whether they know their code.",
                    ),
                    ("Which input would you try next, and why?", "Shows how they think about edge cases."),
                    (
                        "How would this change if the input were a thousand times longer?",
                        "Shows how they judge speed.",
                    ),
                ]
                items = [Question(question=q, reason=f"Demo: {why}", evidence=line) for q, why in texts]
                parsed: Any = Questions(questions=items)
            else:
                areas = [("problem-solving", "good"), ("code-quality", "mixed"), ("testing", "good")]
                reason = "Demo: this rating is made up."
                parsed = Scorecard(scores=[Score(area=a, rating=r, reason=reason, evidence=line) for a, r in areas])
            return {"raw": AIMessage(""), "parsed": parsed, "parsing_error": None}

        return RunnableLambda(answer)


def _first_line_of_code(prompt: str) -> str:
    code = prompt.partition("## Code now")[2].partition("\n")[2]
    return next((line.strip() for line in code.splitlines() if line.strip()), "")
