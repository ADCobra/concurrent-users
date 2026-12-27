"""What goes in and out of the service. FastAPI also makes the API docs from these."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field

# The backend's own limits are lower or the same, so a real interview always fits.
Text = Annotated[str, Field(max_length=200_000)]
ShortText = Annotated[str, Field(max_length=20_000)]


class TestResult(BaseModel):
    input: ShortText
    expected: ShortText
    hidden: bool = False
    # None when the test hasn't been run.
    passed: bool | None = None
    output: ShortText | None = None


class Attempt(BaseModel):
    """The code as it was when someone pressed Run."""

    minute: float
    code: Text
    passed: int
    total: int


class Interview(BaseModel):
    """Has no names, chat or notes, so that they never reach the model's provider."""

    problem: ShortText = ""
    language: str = Field(max_length=20)
    code: Text
    tests: list[TestResult] = Field(default=[], max_length=20)
    run_output: ShortText | None = None
    attempts: list[Attempt] = Field(default=[], max_length=20)
    growth: ShortText | None = None
    minutes: float = 0
    can_run: bool = False


class Question(BaseModel):
    question: str = Field(description="One question to ask the candidate, in plain words.")
    reason: str = Field(description="What the answer would show, in one short sentence.")
    evidence: str = Field(description="One to three lines copied exactly from the code that led to this question.")


class Questions(BaseModel):
    questions: list[Question] = Field(description="Three to five questions, the most useful first.")


Rating = Literal["weak", "mixed", "good", "strong", "unknown"]
Area = Literal["problem-solving", "code-quality", "testing"]


class Score(BaseModel):
    area: Area
    rating: Rating
    reason: str = Field(description="Why, in one or two sentences.")
    evidence: str = Field(
        description="One to three lines copied exactly from the code or a test output. Empty if the rating is unknown."
    )


class Scorecard(BaseModel):
    scores: list[Score] = Field(description="One entry for each area.")


class Warning(BaseModel):
    line: int
    text: str


class Answer(BaseModel):
    model: str
    questions: list[Question] = []
    scores: list[Score] = []
    # Lines of the code that look like they were written for an AI instead of a person.
    warnings: list[Warning] = []
