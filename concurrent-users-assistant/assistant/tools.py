"""What the model can do besides reading. Every call is about this one interview."""

import httpx
from langchain_core.tools import BaseTool, tool

from .schemas import Interview

MAX_OUTPUT = 4_000


def create_tools(interview: Interview, backend: httpx.AsyncClient | None) -> list[BaseTool]:
    tools: list[BaseTool] = []

    if interview.attempts:

        @tool
        async def show_run(number: int) -> str:
            """Shows the code as it was at one of the earlier runs. Runs are numbered from 1."""
            if not 1 <= number <= len(interview.attempts):
                return f"There are only {len(interview.attempts)} runs."
            return interview.attempts[number - 1].code

        tools.append(show_run)

    if interview.can_run and backend:

        @tool
        async def run_code(program_input: str) -> str:
            """Runs the candidate's code as it is now, with an input you choose, and returns what it prints."""
            job = {"language": interview.language, "code": interview.code, "stdin": program_input[:10_000]}
            try:
                resp = await backend.post("/internal/run", json=job)
                resp.raise_for_status()
                return resp.json()["output"][:MAX_OUTPUT]
            except httpx.HTTPError:
                return "The code couldn't be run right now. Go on without it."

        tools.append(run_code)

    return tools
