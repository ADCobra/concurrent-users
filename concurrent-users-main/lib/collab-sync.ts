import * as Y from "yjs";
import {
	Awareness,
	applyAwarenessUpdate,
	encodeAwarenessUpdate,
} from "y-protocols/awareness";

/**
 * Keeps one Yjs document in step across everyone in a space.
 *
 * The backend only passes messages between browsers. It keeps no copy of the
 * document, and it can drop messages while someone is still joining. So as well
 * as sending each edit, every client regularly says what it has (a "sync"
 * message), and anyone whose copy differs replies with the missing part. Applying
 * the same Yjs update twice is harmless, so repeated replies do no damage.
 */
export type SyncMessage =
	| { type: "update"; update: Uint8Array }
	| { type: "awareness"; update: Uint8Array }
	| { type: "sync"; stateVector: Uint8Array; digest: number };

const REMOTE = "remote";

// Socket.io delivers binary data in browsers as ArrayBuffer.
function toBytes(data: unknown): Uint8Array | null {
	if (data instanceof Uint8Array) return data;
	if (data instanceof ArrayBuffer) return new Uint8Array(data);
	return null;
}

export function getCode(doc: Y.Doc) {
	return doc.getText("code");
}

export function getSettings(doc: Y.Doc) {
	return doc.getMap<unknown>("settings");
}

// A state vector doesn't reflect deletions, so compare the content as well.
function digest(doc: Y.Doc): number {
	const content = `${getSettings(doc).get("language") ?? ""}\n${getCode(doc).toString()}`;
	let hash = 5381;
	for (let i = 0; i < content.length; i++) {
		hash = (hash * 33) ^ content.charCodeAt(i);
	}
	return hash >>> 0;
}

function sameBytes(a: Uint8Array, b: Uint8Array) {
	return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

export function createCollabSync(
	doc: Y.Doc,
	awareness: Awareness,
	send: (message: SyncMessage) => void,
) {
	const sendAwareness = (clients: number[]) =>
		send({ type: "awareness", update: encodeAwarenessUpdate(awareness, clients) });

	const onDocUpdate = (update: Uint8Array, origin: unknown) => {
		if (origin !== REMOTE) send({ type: "update", update });
	};
	const onAwarenessUpdate = (
		{ added, updated, removed }: Record<"added" | "updated" | "removed", number[]>,
		origin: unknown,
	) => {
		// Only speak for ourselves: each client notices other people's timeouts on its own.
		const changed = [...added, ...updated, ...removed];
		if (origin !== REMOTE && changed.includes(doc.clientID)) {
			sendAwareness([doc.clientID]);
		}
	};
	doc.on("update", onDocUpdate);
	awareness.on("update", onAwarenessUpdate);

	return {
		/** Tell everyone what we have, so they can send what we are missing. */
		requestSync() {
			send({
				type: "sync",
				stateVector: Y.encodeStateVector(doc),
				digest: digest(doc),
			});
			if (awareness.getLocalState()) sendAwareness([doc.clientID]);
		},

		/** Send everything we have, for someone who has just joined. */
		sendEverything() {
			send({ type: "update", update: Y.encodeStateAsUpdate(doc) });
			if (awareness.getLocalState()) sendAwareness([doc.clientID]);
		},

		receive(message: unknown) {
			const { type, update, stateVector, digest: theirDigest } = (message ??
				{}) as Record<string, unknown>;
			// Anyone in the space can send anything, so a bad message must not break the page.
			try {
				if (type === "update") {
					const bytes = toBytes(update);
					if (bytes) Y.applyUpdate(doc, bytes, REMOTE);
				} else if (type === "awareness") {
					const bytes = toBytes(update);
					if (bytes) applyAwarenessUpdate(awareness, bytes, REMOTE);
				} else if (type === "sync") {
					const theirs = toBytes(stateVector);
					if (!theirs) return;
					const inStep =
						theirDigest === digest(doc) &&
						sameBytes(theirs, Y.encodeStateVector(doc));
					if (!inStep) {
						send({ type: "update", update: Y.encodeStateAsUpdate(doc, theirs) });
					}
				}
			} catch (e) {
				console.error("Ignored an invalid collaboration message", e);
			}
		},

		destroy() {
			doc.off("update", onDocUpdate);
			awareness.off("update", onAwarenessUpdate);
		},
	};
}
