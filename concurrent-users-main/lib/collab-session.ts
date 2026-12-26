import { io } from "socket.io-client";
import * as Y from "yjs";
import {
	Awareness,
	applyAwarenessUpdate,
	encodeAwarenessUpdate,
	removeAwarenessStates,
} from "y-protocols/awareness";
import type { Timer } from "./timer";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting";
export type Role = "host" | "editor" | "viewer";
export type Joining = "editor" | "viewer" | "closed";
export type Member = {
	id: string;
	name: string;
	role: Role;
	/** One for each tab this person has open. */
	clientIds: number[];
};
export type Run = {
	running: boolean;
	by: string;
	language: string;
	ok?: boolean;
	output: string;
};
/** Everything everyone in the space sees, apart from the code and chat. */
export type SpaceState = {
	members: Member[];
	joining: Joining;
	problem: string;
	timer: Timer | null;
	run: Run | null;
	/** The server's clock, because the timer runs on it. */
	now: number;
};
export type ChatMessage = { at: number; from: string; name: string; text: string };

type Reply = { ok: boolean; error?: string };
type JoinReply = Reply & {
	update: ArrayBuffer;
	stateVector: ArrayBuffer;
	myId: string;
	chat: ChatMessage[];
	canRunCode: boolean;
};

const REMOTE = "remote";
// The backend refuses larger edits.
const MAX_EDIT_BYTES = 900_000;

type Options = {
	collabId: string;
	token: string;
	onStatus: (status: ConnectionStatus) => void;
	onJoined: (info: { myId: string; canRunCode: boolean; chat: ChatMessage[] }) => void;
	onState: (state: SpaceState) => void;
	onChat: (message: ChatMessage) => void;
	/** This person can't be in the space: removed, not found or no access. */
	onRefused: (error: string) => void;
	/** The server didn't accept an edit, so this copy no longer matches everyone else's. */
	onEditRefused: (error: string) => void;
};

export type CollabSession = ReturnType<typeof startCollabSession>;

export const getCode = (doc: Y.Doc) => doc.getText("code");
export const getInput = (doc: Y.Doc) => doc.getText("input");
export const getSettings = (doc: Y.Doc) => doc.getMap<unknown>("settings");

/**
 * Opens a live copy of a space. The backend keeps the main copy and saves it. Each
 * browser edits its own Yjs copy, and Yjs merges edits made at the same time.
 */
export function startCollabSession(options: Options) {
	const { collabId, token } = options;
	const doc = new Y.Doc();
	const awareness = new Awareness(doc);
	const socket = io(`${process.env.NEXT_PUBLIC_WS_URI}/`);
	let joined = false;
	let hasUnsentEdits = false;
	let otherTabs = new Set<number>();

	const sendEdit = async (update: Uint8Array) => {
		if (update.byteLength > MAX_EDIT_BYTES) {
			options.onEditRefused("too-large");
			return;
		}
		try {
			const reply: Reply = await socket.emitWithAck("edit", update);
			if (!reply.ok) options.onEditRefused(reply.error ?? "");
		} catch {
			// The connection dropped, so the edit may not have arrived.
			hasUnsentEdits = true;
		}
	};
	doc.on("update", (update: Uint8Array, origin: unknown) => {
		if (origin === REMOTE) return;
		if (joined) void sendEdit(update);
		// Sent on rejoining.
		else hasUnsentEdits = true;
	});

	const sendCursor = () => {
		if (joined) {
			socket.emit("awareness", encodeAwarenessUpdate(awareness, [doc.clientID]));
		}
	};
	awareness.on("update", (_changes: unknown, origin: unknown) => {
		if (origin !== REMOTE) sendCursor();
	});

	socket.on("connect", async () => {
		let reply: JoinReply;
		try {
			reply = await socket.emitWithAck("join", {
				collabId,
				token,
				clientId: doc.clientID,
				stateVector: Y.encodeStateVector(doc),
			});
		} catch {
			return; // The connection dropped again. Reconnecting starts over.
		}
		if (!reply.ok) {
			options.onRefused(reply.error ?? "");
			return;
		}
		Y.applyUpdate(doc, new Uint8Array(reply.update), REMOTE);
		joined = true;
		options.onJoined(reply);
		options.onStatus("connected");
		if (hasUnsentEdits) {
			hasUnsentEdits = false;
			void sendEdit(Y.encodeStateAsUpdate(doc, new Uint8Array(reply.stateVector)));
		}
	});
	socket.on("disconnect", () => {
		joined = false;
		options.onStatus("reconnecting");
	});
	socket.on("removed", () => options.onRefused("removed"));

	socket.on("edit", (update: ArrayBuffer) =>
		Y.applyUpdate(doc, new Uint8Array(update), REMOTE),
	);
	socket.on("awareness", (update: ArrayBuffer) => {
		try {
			applyAwarenessUpdate(awareness, new Uint8Array(update), REMOTE);
		} catch {
			// A bad cursor position from someone else is not worth interrupting anyone for.
		}
	});
	socket.on("chat", options.onChat);
	socket.on("state", (state: SpaceState) => {
		const tabs = new Set(state.members.flatMap((member) => member.clientIds));
		tabs.delete(doc.clientID);
		const someoneIsNew = [...tabs].some((id) => !otherTabs.has(id));
		otherTabs = tabs;
		const gone = [...awareness.getStates().keys()].filter(
			(id) => id !== doc.clientID && !tabs.has(id),
		);
		removeAwarenessStates(awareness, gone, REMOTE);
		if (someoneIsNew) sendCursor();
		options.onState(state);
	});

	return {
		doc,
		awareness,
		/** Asks the backend to do something. Resolves to an error code, or null if it worked. */
		async send(event: string, payload?: unknown): Promise<string | null> {
			if (!joined) return "offline";
			try {
				const reply: Reply = await socket.timeout(60_000).emitWithAck(event, payload);
				return reply.ok ? null : (reply.error ?? "server-error");
			} catch {
				return "offline";
			}
		},
		stop() {
			joined = false;
			socket.disconnect();
			awareness.destroy();
			doc.destroy();
		},
	};
}
