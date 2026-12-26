import { useCallback, useSyncExternalStore } from "react";
import * as Y from "yjs";

/** The smallest single replacement that turns `before` into `after`. */
export function findChange(before: string, after: string) {
	let start = 0;
	const shortest = Math.min(before.length, after.length);
	while (start < shortest && before[start] === after[start]) start++;
	let end = 0;
	while (
		end < shortest - start &&
		before[before.length - 1 - end] === after[after.length - 1 - end]
	) {
		end++;
	}
	return {
		index: start,
		remove: before.length - start - end,
		insert: after.slice(start, after.length - end),
	};
}

/** Binds a plain text box to text that everyone in the space edits. */
export function useSharedText(text: Y.Text) {
	const subscribe = useCallback(
		(listener: () => void) => {
			text.observe(listener);
			return () => text.unobserve(listener);
		},
		[text],
	);
	const value = useSyncExternalStore(
		subscribe,
		() => text.toString(),
		() => "",
	);
	const setValue = (next: string) => {
		const { index, remove, insert } = findChange(text.toString(), next);
		text.doc?.transact(() => {
			text.delete(index, remove);
			text.insert(index, insert);
		});
	};
	return [value, setValue] as const;
}
