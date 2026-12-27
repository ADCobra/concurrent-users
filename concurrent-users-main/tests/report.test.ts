import { describe, expect, it } from "vitest";
import type { Run } from "@/lib/collab-session";
import { findLanguage } from "@/lib/languages";
import { buildReport } from "@/lib/report";

const run: Run = {
	running: false,
	by: "Asha",
	language: "python",
	tests: [
		{ id: "a", passed: true, output: "3" },
		{ id: "b", passed: false, output: "4" },
	],
};
const interview = {
	date: "December 27, 2026",
	people: ["Hanna", "Asha"],
	problem: "Two numbers that add up\n\nFind them.",
	language: findLanguage("python"),
	code: "print(1 + 2)\n",
	tests: [
		{ id: "a", hidden: false, input: "1 2", expected: "3" },
		{ id: "b", hidden: true, input: "2 3", expected: "5" },
		{ id: "c", hidden: true, input: "", expected: "0" },
	],
	run,
	scores: { "problem-solving": 4, communication: 2, verdict: 3 },
	notes: "Asked good questions.\n",
};

describe("buildReport", () => {
	it("puts everything in one file", () => {
		expect(buildReport(interview)).toBe(`# Two numbers that add up

December 27, 2026

People: Hanna, Asha

## Recommendation

Yes

## Scorecard

| Area | Score | |
| --- | --- | --- |
| Problem solving | 4 of 4 | Strong |
| Communication | 2 of 4 | Mixed |

## Notes

Asked good questions.

## Final code (Python)

\`\`\`python
print(1 + 2)
\`\`\`

## Tests

From the last run, by Asha. Edits made after it aren't counted.

1. Test: passed
2. Hidden test: failed
3. Hidden test: no result

## Problem

Find them.
`);
	});

	it("leaves out what nobody filled in", () => {
		const report = buildReport({
			...interview,
			people: [],
			problem: "",
			code: "  \n",
			tests: [],
			run: null,
			scores: {},
			notes: " ",
		});
		expect(report).toBe(`# Interview

December 27, 2026

## Final code (Python)

Nothing was written.
`);
	});

	it("keeps code in its block, whatever is in it", () => {
		const report = buildReport({ ...interview, code: 'doc = """\n```\n# Not a heading\n"""' });
		expect(report).toContain('````python\ndoc = """\n```\n# Not a heading\n"""\n````');
	});
});
