import { useCallback, useMemo, useSyncExternalStore } from "react";
import * as Y from "yjs";

/** What is in a map that several people edit, kept up to date. */
export function useSharedMap(map: Y.Map<unknown>): Record<string, unknown> {
	const subscribe = useCallback(
		(listener: () => void) => {
			map.observe(listener);
			return () => map.unobserve(listener);
		},
		[map],
	);
	// As text, because React compares snapshots and toJSON makes a new object each time.
	const json = useSyncExternalStore(
		subscribe,
		() => JSON.stringify(map),
		() => "{}",
	);
	return useMemo(() => JSON.parse(json), [json]);
}
