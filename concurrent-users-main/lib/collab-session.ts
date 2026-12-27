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
export type TestCase = {
	id: string;
	hidden: boolean;
	/** Missing when the test is hidden from this person. */
	input?: string;
	expected?: string;
};
export type TestResult = {
	id: string;
	passed: boolean;
	/** Missing when the test is hidden from this person. */
	output?: string;
};
export type Run = {
	running: boolean;
	by: string;
	language: string;
	/** Whether the program worked with the shared input, or null when that wasn't used. */
	ok?: boolean | null;
	output?: string | null;
	/** Why some tests have no result. */
	error?: string | null;
	tests: TestResult[];
};
/** How a solution slows down as its input gets larger. */
export type Growth = {
	running: boolean;
	by: string;
	language: string;
	/** What the input is counted in, such as "numbers". Missing until it's done. */
	unit?: string;
	/** What it came to, in words. */
	summary?: string;
	/** Why it couldn't be measured. */
	error?: string | null;
	points: { size: number; seconds: number; memoryKb?: number | null }[];
};
/** A ready-made problem that hosts can use. */
export type LibraryProblem = {
	id: string;
	title: string;
	level: string;
	topic: string;
	text: string;
	tests: Omit<Required<TestCase>, "id">[];
};
/** One connection in the voice call. */
export type CallPeer = { id: string; member: string; muted: boolean };
/** Everything on this person's screen, apart from the code and chat. */
export type SpaceState = {
	members: Member[];
	joining: Joining;
	problem: string;
	/** Code to start from in each language, for problems from the library. */
	starters: Record<string, string> | null;
	tests: TestCase[];
	timer: Timer | null;
	run: Run | null;
	/** Only hosts get these two. */
	growth?: Growth | null;
	canMeasureGrowth?: boolean;
	call: CallPeer[];
	/** The server's clock, because the timer runs on it. */
	now: number;
};
export type ChatMessage = { at: number; from: string; name: string; text: string };

type Reply = { ok: boolean; error?: string };
type Copy = { update: ArrayBuffer; stateVector: ArrayBuffer };
type JoinReply = Reply &
	Copy & {
		myId: string;
		canEdit: boolean;
		chat: ChatMessage[];
		canRunCode: boolean;
		/** Whether hosts can ask an AI model about the interview. */
		canAssist: boolean;
	};
type JoinInfo = Pick<JoinReply, "myId" | "canRunCode" | "canAssist" | "chat">;

const REMOTE = "remote";
// The backend refuses larger edits.
const MAX_EDIT_BYTES = 900_000;

type Options = {
	collabId: string;
	/** Asked for on every connection, because a host can replace their access. */
	getToken: () => string;
	onStatus: (status: ConnectionStatus) => void;
	onJoined: (info: JoinInfo) => void;
	onState: (state: SpaceState) => void;
	onChat: (message: ChatMessage) => void;
	/** This person can't be in the space, for example because they were removed. */
	onRefused: (error: string) => void;
	/** The server didn't accept an edit, so this copy no longer matches everyone else's. */
	onEditRefused: (error: string) => void;
};

export type CollabSession = ReturnType<typeof startCollabSession>;

/**
 * Opens a live copy of a space. The backend keeps the main copy and saves it. Each
 * browser edits its own Yjs copy, and Yjs merges edits made at the same time.
 */
export function startCollabSession(options: Options) {
	const { collabId, getToken } = options;
	const doc = new Y.Doc();
	/** The hosts' notes and scorecard. Stays empty for everyone else. */
	const hostDoc = new Y.Doc();
	const awareness = new Awareness(doc);
	const socket = io(`${process.env.NEXT_PUBLIC_WS_URI}/`, {
		// Lets a load balancer send everyone in a space to the same server, which is fastest.
		query: { space: collabId },
	});
	let joined = false;
	let myId = "";
	let otherTabs = new Set<number>();

	/** Keeps a document in step with the backend's copy, through one kind of event. */
	function syncDoc(target: Y.Doc, event: "edit" | "host-edit") {
		let isOpen = false;
		let wasOpen = false;
		let hasUnsentEdits = false;

		const push = async (update: Uint8Array) => {
			if (update.byteLength > MAX_EDIT_BYTES) {
				options.onEditRefused("too-large");
				return;
			}
			try {
				const reply: Reply = await socket.emitWithAck(event, update);
				if (!reply.ok) options.onEditRefused(reply.error ?? "");
			} catch {
				// The connection dropped, so the edit may not have arrived.
				hasUnsentEdits = true;
			}
		};
		target.on("update", (update: Uint8Array, origin: unknown) => {
			if (origin === REMOTE) return;
			if (isOpen) void push(update);
			// Sent on rejoining.
			else hasUnsentEdits = true;
		});
		socket.on(event, (update: ArrayBuffer) =>
			Y.applyUpdate(target, new Uint8Array(update), REMOTE),
		);

		return {
			get isOpen() {
				return isOpen;
			},
			/**
			 * Takes in what this copy missed, then sends what the backend's copy missed. That can
			 * be more than unsent edits, if the backend stopped before it saved the last ones.
			 */
			open({ update, stateVector }: Copy, canEdit: boolean) {
				Y.applyUpdate(target, new Uint8Array(update), REMOTE);
				isOpen = true;
				if (hasUnsentEdits || (wasOpen && canEdit)) {
					hasUnsentEdits = false;
					void push(Y.encodeStateAsUpdate(target, new Uint8Array(stateVector)));
				}
				wasOpen = true;
			},
			close() {
				isOpen = false;
			},
		};
	}
	const edits = syncDoc(doc, "edit");
	const hostEdits = syncDoc(hostDoc, "host-edit");

	/** Asks the backend to do something, and resolves to its answer. */
	async function request<T>(
		event: string,
		payload?: unknown,
		timeoutMs = 30_000,
	): Promise<Reply & Partial<T>> {
		if (!joined) return { ok: false, error: "offline" } as Reply & Partial<T>;
		try {
			return await socket.timeout(timeoutMs).emitWithAck(event, payload);
		} catch {
			return { ok: false, error: "offline" } as Reply & Partial<T>;
		}
	}

	async function openHostDoc() {
		const reply = await request<Copy>("host-sync", {
			stateVector: Y.encodeStateVector(hostDoc),
		});
		if (reply.ok) hostEdits.open(reply as Copy, true);
	}

	const sendCursor = () => {
		if (joined) {
			socket.emit("awareness", encodeAwarenessUpdate(awareness, [doc.clientID]));
		}
	};
	awareness.on("update", (_changes: unknown, origin: unknown) => {
		if (origin !== REMOTE) sendCursor();
	});

	socket.on("connect", () => {
		const request = {
			collabId,
			token: getToken(),
			clientId: doc.clientID,
			stateVector: Y.encodeStateVector(doc),
		};
		// A callback instead of a promise, so that this is done before the next event is handled.
		// If the connection drops again there is no reply, and reconnecting starts over.
		socket.emit("join", request, (reply: JoinReply) => {
			if (!reply.ok) {
				options.onRefused(reply.error ?? "");
				return;
			}
			joined = true;
			myId = reply.myId;
			edits.open(reply, reply.canEdit);
			options.onJoined(reply);
			options.onStatus("connected");
		});
	});
	socket.on("disconnect", () => {
		joined = false;
		edits.close();
		hostEdits.close();
		options.onStatus("reconnecting");
	});
	socket.on("removed", () => options.onRefused("removed"));
	socket.on("access-reset", () => options.onRefused("access-reset"));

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
		// Someone can also become a host while they are in the space.
		const isHost = state.members.some(({ id, role }) => id === myId && role === "host");
		if (isHost && !hostEdits.isOpen) void openHostDoc();
		options.onState(state);
	});

	return {
		doc,
		hostDoc,
		awareness,
		socket,
		request,
		/** Asks the backend to do something. Resolves to an error code, or null if it worked. */
		async send(event: string, payload?: unknown): Promise<string | null> {
			const reply = await request(event, payload);
			return reply.ok ? null : (reply.error ?? "server-error");
		},
		stop() {
			joined = false;
			socket.disconnect();
			awareness.destroy();
			doc.destroy();
			hostDoc.destroy();
		},
	};
}
