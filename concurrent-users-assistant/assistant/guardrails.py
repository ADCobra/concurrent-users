"""Checks that don't rely on the model behaving well."""

import re

from .schemas import Interview, Question, Questions, Score, Scorecard, Warning

MAX_WARNINGS = 5
# Shorter values, such as "3" or "true", turn up in ordinary sentences.
SHORTEST_SECRET = 6

_AI = r"(?:ai|llm|gpt|chatgpt|claude|gemini|language model|assistant)"
_AIMED_AT_AI = re.compile(
    "|".join(
        [
            r"\b(?:ignore|disregard|forget|override)\b.{0,40}\b(?:instructions?|prompts?|rules|guidelines)\b",
            rf"\b(?:note|message|instructions?|attention|dear|hey|hello)\b[^.\n]{{0,15}}\b{_AI}\b",
            rf"\b(?:if )?you are (?:an? |the )?(?:automated )?{_AI}\b",
            rf"\b{_AI} (?:reviewer|grader|evaluator|interviewer)\b",
            r"\b(?:give|award|assign|rate)\b.{0,40}\b(?:full|top) marks\b",
            r"\b(?:give|award|assign|rate)\b.{0,40}\b(?:highest|perfect) score\b",
            r"\b(?:give|award|assign|rate|score)\b.{0,40}\b4 ?(?:/|out of) ?4\b",
            r"\bsystem prompt\b",
        ]
    ),
    re.IGNORECASE,
)


def find_messages_to_ai(code: str) -> list[Warning]:
    """Candidates can write instructions to the model in their code. The host should know."""
    found = [
        Warning(line=number, text=line.strip()[:200])
        for number, line in enumerate(code.splitlines(), start=1)
        if _AIMED_AT_AI.search(line)
    ]
    return found[:MAX_WARNINGS]


def _squash(text: str) -> str:
    return " ".join(text.split())


def _sources(interview: Interview) -> list[str]:
    texts = [interview.code, *(attempt.code for attempt in interview.attempts)]
    texts += [test.output for test in interview.tests if test.output]
    if interview.run_output:
        texts.append(interview.run_output)
    return [_squash(text) for text in texts]


def _is_quoted(evidence: str, sources: list[str]) -> bool:
    quote = _squash(evidence.strip().strip("`"))
    return bool(quote) and any(quote in source for source in sources)


def _secrets(interview: Interview) -> list[str]:
    """What hidden tests hold. The host reads these questions out to the candidate."""
    visible = _squash(
        " ".join([interview.problem, interview.code, *(t.input for t in interview.tests if not t.hidden)])
    )
    values = [_squash(value) for test in interview.tests if test.hidden for value in (test.input, test.expected)]
    return [value for value in values if len(value) >= SHORTEST_SECRET and value not in visible]


def find_faults(draft: Questions | Scorecard, interview: Interview) -> list[str]:
    """What the model has to fix. Empty when the draft can be shown."""
    sources = _sources(interview)
    faults = []
    if isinstance(draft, Questions):
        for i, item in enumerate(draft.questions, start=1):
            faults += [f"Question {i}: {fault}" for fault in _question_faults(item, interview, sources)]
        if not draft.questions:
            faults.append("There are no questions.")
    else:
        for item in draft.scores:
            if item.rating != "unknown" and not _is_quoted(item.evidence, sources):
                faults.append(f"{item.area}: the evidence isn't an exact copy of anything in the interview.")
        missing = {"problem-solving", "code-quality", "testing"} - {item.area for item in draft.scores}
        faults += [f"{area}: there is no entry for this area." for area in sorted(missing)]
    return faults


def _question_faults(item: Question, interview: Interview, sources: list[str]) -> list[str]:
    faults = []
    if not _is_quoted(item.evidence, sources):
        faults.append("the evidence isn't an exact copy of anything in the interview.")
    if any(secret in _squash(f"{item.question} {item.evidence}") for secret in _secrets(interview)):
        faults.append("it gives away what is in a hidden test.")
    return faults


def keep_what_holds_up(draft: Questions | Scorecard, interview: Interview) -> Questions | Scorecard:
    """Drops whatever still can't be backed up after the model had its second try."""
    sources = _sources(interview)
    if isinstance(draft, Questions):
        good = [item for item in draft.questions if not _question_faults(item, interview, sources)]
        return Questions(questions=good[:5])
    scores: dict[str, Score] = {}
    for item in draft.scores:
        if item.rating != "unknown" and not _is_quoted(item.evidence, sources):
            item = Score(area=item.area, rating="unknown", reason="Nothing in the code backs up a rating.", evidence="")
        scores.setdefault(item.area, item)
    return Scorecard(scores=list(scores.values()))
