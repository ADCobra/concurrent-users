// The backend applies the same limits.
export const MIN_NAME_LENGTH = 3;
export const MAX_NAME_LENGTH = 40;

/** Returns the trimmed name, or null when it is too short to use. */
export function cleanUserName(input: string): string | null {
	const name = input.trim();
	return name.length >= MIN_NAME_LENGTH ? name : null;
}
