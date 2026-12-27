export type SpaceEvent = {
	at: number;
	kind: "edit" | "chat" | "run" | "problem" | "tests" | "joined" | "left" | "removed";
	/** A Yjs update in base64, for edits. */
	update: string | null;
	data: Record<string, unknown> | null;
};

const MESSAGES: Record<string, string> = {
	"not-found": "This space doesn't exist or has been deleted.",
	closed: "The host isn't letting new people in right now.",
	removed: "The host removed you from this space.",
	"invalid-name": "Please check your name.",
	"too-many-requests": "Too many tries. Wait a minute, then try again.",
	"host-only": "Only the host can replay this space.",
	"no-access": "Join the space first.",
	"old-host-link": "This host link doesn't work any more. Check that you have the whole link, or use the newest one.",
	"access-reset": "Your host link was replaced, so this device can't use the space any more. Open the new link to get back in.",
};

/** The text to show for one of the backend's error codes. */
export function describeError(code: unknown) {
	return MESSAGES[String(code)] ?? "Something went wrong. Please try again.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	let resp: Response;
	try {
		resp = await fetch(`${process.env.NEXT_PUBLIC_API_URI}${path}`, init);
	} catch {
		throw new Error("Couldn't reach the server. Check your connection.");
	}
	const body = await resp.json().catch(() => null);
	if (!resp.ok || !body) throw new Error(describeError(body?.error));
	return body;
}

const post = <T>(path: string, body: unknown) =>
	request<T>(path, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});

type Access = { collabId: string; token: string };

export const createSpace = (name: string) =>
	post<Access>("/collab/createRoom", { name });

export const joinSpace = (collabId: string, name: string, token: string | null) =>
	post<Access>("/collab/joinRoom", { collabId, name, token });

/** Rejects if the token from a host link doesn't make someone a host of this space. */
export const checkHostLink = (collabId: string, token: string) =>
	post<{ name: string }>("/collab/hostAccess", { collabId, token });

export const getPlayback = (collabId: string, token: string) =>
	request<{ events: SpaceEvent[] }>(
		`/collab/playback/${encodeURIComponent(collabId)}`,
		{ headers: { Authorization: `Bearer ${token}` } },
	);
