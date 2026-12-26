import { useSyncExternalStore } from "react";

const STORAGE_KEY = "conc-users:user-name";
export const MIN_NAME_LENGTH = 3;

const listeners = new Set<() => void>();
// Used when the browser blocks localStorage, so the name still lasts for the visit.
let fallbackName: string | null = null;

function readName(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY) ?? fallbackName;
	} catch {
		return fallbackName;
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

export function saveUserName(name: string) {
	fallbackName = name;
	try {
		localStorage.setItem(STORAGE_KEY, name);
	} catch {
		// fallbackName already holds it
	}
	listeners.forEach((listener) => listener());
}

/** The saved name, null when there is none, or undefined while the page is still loading. */
export function useUserName(): string | null | undefined {
	return useSyncExternalStore<string | null | undefined>(
		subscribe,
		readName,
		() => undefined,
	);
}

/** Returns the trimmed name, or null when it is too short to use. */
export function cleanUserName(input: string): string | null {
	const name = input.trim();
	return name.length >= MIN_NAME_LENGTH ? name : null;
}
