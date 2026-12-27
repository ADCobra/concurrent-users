import type { Run, TestCase } from "./collab-session";
import type { Language } from "./languages";
import { splitProblem } from "./problem";
import { AREAS, describeScore, SCORES, VERDICT, VERDICTS } from "./scorecard";

type Interview = {
	date: string;
	people: string[];
	problem: string;
	language: Language;
	code: string;
	tests: TestCase[];
	run: Run | null;
	scores: Record<string, unknown>;
	notes: string;
};

/** Puts code in a block that nothing inside it can end early. */
function codeBlock(code: string, language: string) {
	const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((ticks) => ticks.length));
	const fence = "`".repeat(longest + 1);
	return `${fence}${language}\n${code.trimEnd()}\n${fence}`;
}

/** What the last run said about each test. */
function describeTests(tests: TestCase[], run: Run | null) {
	if (!tests.length) return "";
	const lines = tests.map(({ id, hidden }, i) => {
		const result = run?.tests.find((entry) => entry.id === id);
		const outcome = !result ? "no result" : result.passed ? "passed" : "failed";
		return `${i + 1}. ${hidden ? "Hidden test" : "Test"}: ${outcome}`;
	});
	const intro = run
		? `From the last run, by ${run.by}. Edits made after it aren't counted.`
		: "The code hasn't been run.";
	return `${intro}\n\n${lines.join("\n")}`;
}

/** The hosts' notes and scorecard with the final code, as one Markdown file. */
export function buildReport(interview: Interview) {
	const { date, people, problem, language, code, tests, run, scores, notes } = interview;
	const { title, text } = splitProblem(problem);
	const verdict = describeScore(VERDICTS, scores[VERDICT]);
	const scored = AREAS.map(({ id, label }) => ({ label, score: describeScore(SCORES, scores[id]), value: scores[id] }))
		.filter(({ score }) => score)
		.map(({ label, score, value }) => `| ${label} | ${value} of ${SCORES.length} | ${score} |`);

	const sections = [
		["Recommendation", verdict],
		["Scorecard", scored.length && ["| Area | Score | |", "| --- | --- | --- |", ...scored].join("\n")],
		["Notes", notes.trim()],
		[`Final code (${language.label})`, code.trim() ? codeBlock(code, language.id) : "Nothing was written."],
		["Tests", describeTests(tests, run)],
		["Problem", text],
	];
	return [
		`# ${title || "Interview"}`,
		`${date}${people.length ? `\n\nPeople: ${people.join(", ")}` : ""}`,
		...sections.filter(([, body]) => body).map(([name, body]) => `## ${name}\n\n${body}`),
	].join("\n\n") + "\n";
}
