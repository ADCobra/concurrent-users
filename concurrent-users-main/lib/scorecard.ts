/** What hosts score, from 1 to 4. The ids are saved with the space. */
export const AREAS = [
	{ id: "problem-solving", label: "Problem solving" },
	{ id: "code-quality", label: "Code quality" },
	{ id: "communication", label: "Communication" },
	{ id: "testing", label: "Testing and debugging" },
];
export const SCORES = ["Weak", "Mixed", "Good", "Strong"];

export const VERDICT = "verdict";
export const VERDICTS = ["Strong no", "No", "Yes", "Strong yes"];

/** The text for a saved score, or null if there is none. */
export function describeScore(options: string[], score: unknown) {
	return typeof score === "number" ? (options[score - 1] ?? null) : null;
}
