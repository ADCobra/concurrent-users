"""
How an answer gets made:

    investigate <-> use_tools
         |
       write <-> revise        (at most one revision)
         |
       finish

The model studies the interview, with tools if it wants them. It then writes an answer that fits
a schema. Code, not the model, checks that answer against the interview before the host sees it.
"""

import secrets
from operator import add
from typing import Annotated, Literal, TypedDict

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import BaseTool
from langgraph.graph import END, START, StateGraph

from . import prompts
from .guardrails import find_faults, keep_what_holds_up
from .schemas import Interview, Questions, Scorecard

Kind = Literal["questions", "scorecard"]
SCHEMAS = {"questions": Questions, "scorecard": Scorecard}
MAX_TOOL_CALLS = 4
MAX_DRAFTS = 2


class ModelFailed(Exception):
    """The model answered, but not with anything usable."""


class State(TypedDict, total=False):
    messages: Annotated[list[AnyMessage], add]
    draft: Questions | Scorecard | None
    drafts: int
    faults: list[str]
    input_tokens: Annotated[int, add]
    output_tokens: Annotated[int, add]
    tool_calls: Annotated[int, add]


def _tokens(message: AIMessage) -> dict:
    usage = message.usage_metadata or {}
    return {"input_tokens": usage.get("input_tokens", 0), "output_tokens": usage.get("output_tokens", 0)}


def _findings(messages: list[AnyMessage]) -> str:
    """The investigation as plain text, so that writing starts as a new conversation.

    Some providers reject a conversation whose tools change halfway.
    """
    lines = []
    for message in messages:
        if isinstance(message, AIMessage):
            lines += [f"You called {call['name']} with {call['args']}." for call in message.tool_calls]
            if message.text.strip():
                lines.append(message.text.strip())
        elif isinstance(message, ToolMessage):
            lines.append(f"It returned:\n{message.text}")
    return "\n\n".join(lines) or "Nothing."


def build_graph(model: BaseChatModel, kind: Kind, interview: Interview, tools: list[BaseTool]):
    tag = f"interview-{secrets.token_hex(8)}"
    role = SystemMessage(prompts.ROLE.format(tag=tag))
    material = prompts.describe_interview(interview, tag)
    by_name = {tool.name: tool for tool in tools}
    investigator = model.bind_tools(tools) if tools else model
    # Not a forced tool call, because some models refuse those.
    writer = model.with_structured_output(SCHEMAS[kind], method="json_schema", include_raw=True)

    async def investigate(state: State) -> State:
        intro = [role, HumanMessage(f"{material}\n\n{prompts.INVESTIGATE.format(calls=MAX_TOOL_CALLS)}")]
        message = await investigator.ainvoke([*intro, *state.get("messages", [])])
        return {"messages": [message], **_tokens(message)}

    async def use_tools(state: State) -> State:
        used = state.get("tool_calls", 0)
        results = []
        calls = state["messages"][-1].tool_calls
        for i, call in enumerate(calls):
            if used + i >= MAX_TOOL_CALLS:
                text = "You have no tool calls left. Write down what you found."
            elif call["name"] not in by_name:
                text = "There is no such tool."
            else:
                try:
                    text = await by_name[call["name"]].ainvoke(call["args"])
                except ValueError:
                    text = "Those arguments don't fit this tool."
            results.append(ToolMessage(text, tool_call_id=call["id"], name=call["name"]))
        return {"messages": results, "tool_calls": len(calls)}

    async def write(state: State) -> State:
        parts = [material, f"What you found:\n\n{_findings(state['messages'])}", prompts.TASKS[kind]]
        if state.get("faults"):
            parts.append(f"Your last draft:\n\n{state['draft'].model_dump_json()}" if state["draft"] else "")
            parts.append(prompts.REVISE.format(faults="\n".join(f"- {fault}" for fault in state["faults"])))
        result = await writer.ainvoke([role, HumanMessage("\n\n".join(part for part in parts if part))])
        draft = result["parsed"]
        faults = find_faults(draft, interview) if draft else ["It didn't have the fields that were asked for."]
        return {
            "draft": draft,
            "faults": faults,
            "drafts": state.get("drafts", 0) + 1,
            **_tokens(result["raw"]),
        }

    async def finish(state: State) -> State:
        if not state["draft"]:
            raise ModelFailed("no answer in the right form")
        draft = keep_what_holds_up(state["draft"], interview)
        if isinstance(draft, Questions) and not draft.questions:
            raise ModelFailed("none of the questions could be backed up")
        return {"draft": draft}

    def after_investigating(state: State) -> str:
        has_calls = bool(state["messages"][-1].tool_calls)
        return "use_tools" if has_calls and state.get("tool_calls", 0) < MAX_TOOL_CALLS else "write"

    def after_writing(state: State) -> str:
        return "write" if state["faults"] and state["drafts"] < MAX_DRAFTS else "finish"

    graph = StateGraph(State)
    for node in (investigate, use_tools, write, finish):
        graph.add_node(node.__name__, node)
    graph.add_edge(START, "investigate")
    graph.add_conditional_edges("investigate", after_investigating, ["use_tools", "write"])
    graph.add_edge("use_tools", "investigate")
    graph.add_conditional_edges("write", after_writing, ["write", "finish"])
    graph.add_edge("finish", END)
    return graph.compile()
