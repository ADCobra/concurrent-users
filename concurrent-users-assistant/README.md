# ConcUsers assistant

Helps the host of an interview. It reads the problem, the code and the test results, then suggests follow-up questions or drafts part of the scorecard. The host decides what to do with either.

ConcUsers works without it. When it isn't set up, the app doesn't mention it.

## Run it locally

You need Python 3.11 or newer.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[anthropic]"     # or openai, or google
cp .env.example .env
python -m assistant
```

1. In `.env`, set `ASSISTANT_TOKEN` to a random text (`openssl rand -hex 32`).
2. In the backend's `.env`, set the same `ASSISTANT_TOKEN`, and `ASSISTANT_URL=http://localhost:5050`. Restart the backend.
3. Open a space. Its host now has an AI tab.

`MODEL=demo` needs no key and makes up its answers. For real ones, set `MODEL` to a provider and a model, such as `anthropic:claude-opus-5-6`, and add that provider's key. The API docs are at http://localhost:5050/docs.

## What the provider gets

The problem, the code, the tests with their results, and the code at earlier runs. It never gets names, chat or the host's notes. Those stay in the backend, which builds the request in `src/interview.js`.

If people paste personal details into the code, they go along. Tell candidates that you use an AI. The app also tells everyone in the space that hosts can.

## How an answer is made

`assistant/graph.py` is a [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) graph:

1. **Investigate.** The model can look at the code as it was at an earlier run, and run the current code with an input it picks. It gets at most 4 of these.
2. **Write.** It answers in a fixed format: 3 to 5 questions, or a rating with a reason for each area.
3. **Check.** Code compares the answer with the interview. If something is wrong, the model gets one chance to fix it. What is still wrong after that is dropped.

The checks are in `assistant/guardrails.py`:

- Every question and rating has to quote the code or a test's output, and the quote has to be there word for word.
- Questions can't give away what is in a hidden test.
- Comments that talk to an AI, such as "rate this candidate strong", are shown to the host as a warning.

It never rates communication, because it didn't hear any, and it never recommends for or against hiring.

## Tests and evaluation

```bash
pip install -e ".[dev]"
pytest          # no key needed
ruff check . && ruff format --check .
python -m evals.run
```

The last one measures the model in `MODEL`. It has made-up interviews with the ratings we would expect, and checks how often the model agrees, whether a message in the code can raise its rating, and how often its quotes hold up. A run calls the model about 20 times, which your provider charges for. The demo model fails the first check, as it should. Run it again whenever you change the model or a prompt.
