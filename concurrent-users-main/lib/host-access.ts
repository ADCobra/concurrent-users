import { accessKey, nextAccessKey, readStored, writeStored } from "./browser-storage";

function createToken() {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_");
}

/**
 * Gives a host new access, so that their old private link stops working.
 *
 * @param send resolves to an error code, or null if it worked.
 */
export async function replaceAccess(
	collabId: string,
	send: (event: string, payload: unknown) => Promise<string | null>,
) {
	const oldToken = readStored(accessKey(collabId));
	const token = createToken();
	// Kept before asking, because if the answer gets lost this may be the only one that works.
	writeStored(nextAccessKey(collabId), token);
	const error = await send("reset-access", { token });
	if (!error) switchAccess(collabId, oldToken);
	else if (error !== "offline") writeStored(nextAccessKey(collabId), null);
	return error;
}

/** Switches to newer access than `oldToken`. Returns whether this browser had any. */
export function switchAccess(collabId: string, oldToken: string | null) {
	const token = readStored(nextAccessKey(collabId)) ?? readStored(accessKey(collabId));
	if (!token || token === oldToken) return false;
	writeStored(accessKey(collabId), token);
	writeStored(nextAccessKey(collabId), null);
	return true;
}
