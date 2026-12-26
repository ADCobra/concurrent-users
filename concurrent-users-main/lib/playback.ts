import * as Y from "yjs";
import type { SpaceEvent } from "./api";
import { getCode, getInput, getSettings } from "./collab-session";

// Long pauses are shortened, so that a replay keeps moving.
const MAX_GAP_MS = 3_000;

export type Step = SpaceEvent & {
	/** When this happens in the replay. */
	offset: number;
};

export function buildTimeline(events: SpaceEvent[]): Step[] {
	let offset = 0;
	return events.map((event, i) => {
		if (i > 0) {
			offset += Math.min(Math.max(0, event.at - events[i - 1].at), MAX_GAP_MS);
		}
		return { ...event, offset };
	});
}

/** How many steps have happened by `position`. */
export function stepsDone(steps: Step[], position: number) {
	let low = 0;
	let high = steps.length;
	while (low < high) {
		const middle = (low + high) >> 1;
		if (steps[middle].offset <= position) low = middle + 1;
		else high = middle;
	}
	return low;
}

const fromBase64 = (text: string) =>
	Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** Rebuilds the code as it was after any number of steps. */
export function createReplay(steps: Step[]) {
	let doc = new Y.Doc();
	let applied = 0;
	return function codeAfter(count: number) {
		// Edits can't be taken back, so going backwards means starting again.
		if (count < applied) {
			doc = new Y.Doc();
			applied = 0;
		}
		for (; applied < count; applied++) {
			const { update } = steps[applied];
			if (update) Y.applyUpdate(doc, fromBase64(update));
		}
		return {
			code: getCode(doc).toString(),
			input: getInput(doc).toString(),
			language: getSettings(doc).get("language"),
		};
	};
}
