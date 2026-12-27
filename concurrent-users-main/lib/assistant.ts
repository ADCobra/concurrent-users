/** The host's AI assistant: what it answers, and how to ask it. */
import { useState } from "react";
import type { CollabSession } from "./collab-session";
import { SCORES } from "./scorecard";
import { useSharedMap } from "./shared-map";
import { getAnswers } from "./space-doc";

export type AnswerKind = "questions" | "scorecard";
type Question = { question: string; reason: string; evidence: string };
export type DraftScore = {
	/** The id of one of the scorecard's areas. */
	area: string;
	rating: "weak" | "mixed" | "good" | "strong" | "unknown";
	reason: string;
	evidence: string;
};
export type Answer = {
	/** When it came in, in milliseconds. */
	at: number;
	model: string;
	questions: Question[];
	scores: DraftScore[];
	/** Lines of the code that seem to be written for an AI. */
	warnings: { line: number; text: string }[];
};

// The backend gives up before this.
const TIMEOUT_MS = 180_000;

const ERRORS: Record<string, string> = {
	offline: "You're offline. Try again when you're connected.",
	"no-code": "There's no code to look at yet.",
	"assistant-key": "The assistant's key for the model doesn't work. Whoever runs this server can fix that.",
	"assistant-busy": "The model is busy right now. Try again in a minute.",
	"assistant-down": "The assistant isn't running right now.",
	"assistant-limit": "That's the most it answers in an hour. Try again later.",
	"assistant-working": "It's still working on another request in this space.",
	"too-fast": "That was a lot at once. Wait a few seconds, then try again.",
};
export const describeAssistantError = (code = "") => ERRORS[code] ?? "That didn't work. Please try again.";

/** The score that a rating stands for, from 1 to 4, or null if there wasn't enough to go on. */
export function toScore(rating: DraftScore["rating"]) {
	const index = SCORES.findIndex((name) => name.toLowerCase() === rating);
	return index < 0 ? null : index + 1;
}

/** Keeps a request going while the host looks at something else. */
export function useAssistant(session: CollabSession | null) {
	const [asking, setAsking] = useState<AnswerKind | null>(null);
	const [error, setError] = useState("");

	async function ask(kind: AnswerKind) {
		if (!session) return;
		setAsking(kind);
		setError("");
		const reply = await session.request<{ answer: Omit<Answer, "at"> }>("assistant", { kind }, TIMEOUT_MS);
		setAsking(null);
		// In the hosts' own document, so that they all see it, on every device.
		if (reply.ok) getAnswers(session.hostDoc).set(kind, { ...reply.answer, at: Date.now() });
		else setError(describeAssistantError(reply.error));
	}
	return { asking, error, ask };
}
export type AssistantControls = ReturnType<typeof useAssistant>;

export function useAnswers(session: CollabSession) {
	return useSharedMap(getAnswers(session.hostDoc)) as Partial<Record<AnswerKind, Answer>>;
}
