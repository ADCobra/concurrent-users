import { io } from "socket.io-client";
import * as Y from "yjs";
import { Awareness } from "y-protocols/awareness";
import { createCollabSync, type SyncMessage } from "./collab-sync";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting";
export type Member = { id: number; name: string; isYou: boolean };

const SYNC_INTERVAL = 10_000;
// Extra early syncs, because the backend ignores messages until it finishes a join.
const EARLY_SYNCS = [500, 2_000, 5_000];
// The backend closes the connection on messages over 1 MB.
const MAX_MESSAGE_BYTES = 900_000;

type Options = {
	collabId: string;
	userName: string;
	onStatus: (status: ConnectionStatus) => void;
	onMembers: (members: Member[]) => void;
	onJoined: (name: string) => void;
	onLeft: (name: string) => void;
	onTooLarge: () => void;
};

export type CollabSession = ReturnType<typeof startCollabSession>;

/**
 * The backend stops relaying for a connection whose user name is already active in
 * the space, which happens after a reload or when two people share a name. Adding
 * the connection id keeps every join unique; it is removed again before display.
 */
export function toJoinId(name: string, connectionId: string) {
	return `${name}#${connectionId}`;
}

export function fromJoinId(joinId: unknown): string {
	const text = String(joinId ?? "");
	const end = text.lastIndexOf("#");
	return (end > 0 ? text.slice(0, end) : text) || "Someone";
}

export function startCollabSession(options: Options) {
	const { collabId, userName } = options;
	const doc = new Y.Doc();
	const awareness = new Awareness(doc);
	const socket = io(`${process.env.NEXT_PUBLIC_WS_URI}/`);
	let joinId = "";
	let timers: ReturnType<typeof setTimeout>[] = [];
	let warnedTooLarge = false;

	const sync = createCollabSync(doc, awareness, (message: SyncMessage) => {
		// Nothing is queued while offline: the sync on reconnecting covers it.
		if (!socket.connected) return;
		if ("update" in message && message.update.byteLength > MAX_MESSAGE_BYTES) {
			if (!warnedTooLarge) options.onTooLarge();
			warnedTooLarge = true;
			return;
		}
		socket.emit("send-code-change", message);
	});

	const names = new Map<number, string>();
	const onMembersChange = () => {
		const members: Member[] = [];
		awareness.getStates().forEach((state, id) => {
			const name = state.user?.name;
			if (typeof name === "string" && name) {
				members.push({ id, name, isYou: id === doc.clientID });
			}
		});
		const present = new Set(members.map((member) => member.id));
		names.forEach((name, id) => {
			if (!present.has(id)) {
				names.delete(id);
				if (id !== doc.clientID) options.onLeft(name);
			}
		});
		members.forEach((member) => names.set(member.id, member.name));
		options.onMembers(members.sort((a, b) => Number(b.isYou) - Number(a.isYou)));
	};
	awareness.on("change", onMembersChange);
	const appear = () => awareness.setLocalState({ user: { name: userName } });
	appear();

	socket.on("connect", () => {
		joinId = toJoinId(userName, socket.id ?? "");
		socket.emit("join-room", { collabId, user: joinId });
		options.onStatus("connected");
		timers.forEach(clearTimeout);
		timers = EARLY_SYNCS.map((delay) => setTimeout(sync.requestSync, delay));
	});
	socket.on("disconnect", () => options.onStatus("reconnecting"));
	socket.on("user-joined", (joined) => {
		options.onJoined(fromJoinId(joined));
		sync.sendEverything();
	});
	socket.on("receive-code-change", sync.receive);
	const interval = setInterval(sync.requestSync, SYNC_INTERVAL);

	// Closing the tab doesn't run React's cleanup, so say goodbye here too.
	const onPageHide = () => awareness.setLocalState(null);
	// The browser can bring the page back from its cache.
	const onPageShow = (e: PageTransitionEvent) => {
		if (e.persisted) appear();
	};
	window.addEventListener("pagehide", onPageHide);
	window.addEventListener("pageshow", onPageShow);

	return {
		doc,
		awareness,
		stop() {
			window.removeEventListener("pagehide", onPageHide);
			window.removeEventListener("pageshow", onPageShow);
			clearInterval(interval);
			timers.forEach(clearTimeout);
			awareness.off("change", onMembersChange);
			awareness.setLocalState(null);
			if (socket.connected) socket.emit("send-left-room", joinId);
			sync.destroy();
			awareness.destroy();
			socket.disconnect();
			doc.destroy();
		},
	};
}
