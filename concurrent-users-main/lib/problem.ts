const TITLE = /^(.{1,80})(?:\n\s*\n|$)/;

/** Takes a short first line as the title, if it stands on its own. */
export function splitProblem(problem: string) {
	const text = problem.trim();
	const match = TITLE.exec(text);
	return match
		? { title: match[1], text: text.slice(match[0].length) }
		: { title: "", text };
}
