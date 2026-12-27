import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "conc-users:";
const listeners = new Set<() => void>();
// Used when the browser blocks localStorage, so values still last for the visit.
const fallback = new Map<string, string>();

export function readStored(key: string): string | null {
	try {
		return localStorage.getItem(PREFIX + key) ?? fallback.get(key) ?? null;
	} catch {
		return fallback.get(key) ?? null;
	}
}

export function writeStored(key: string, value: string | null) {
	if (value === null) fallback.delete(key);
	else fallback.set(key, value);
	try {
		if (value === null) localStorage.removeItem(PREFIX + key);
		else localStorage.setItem(PREFIX + key, value);
	} catch {
		// fallback already holds it
	}
	listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

/** The stored value, null when there is none, or undefined while the page is still loading. */
export function useStored(key: string): string | null | undefined {
	const read = useCallback(() => readStored(key), [key]);
	return useSyncExternalStore<string | null | undefined>(
		subscribe,
		read,
		() => undefined,
	);
}

export const USER_NAME = "user-name";
export const EDITOR_THEME = "editor-theme";
/** Where this browser keeps its access to a space. */
export const accessKey = (collabId: string) => `space:${collabId}`;
/** Holds new access while the backend is being asked to accept it. */
export const nextAccessKey = (collabId: string) => `space:${collabId}:next`;
