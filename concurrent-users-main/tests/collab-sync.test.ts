import { afterEach, describe, expect, it, vi } from "vitest";
import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { fromJoinId, toJoinId } from "@/lib/collab-session";
import { createCollabSync, getCode, getSettings } from "@/lib/collab-sync";

const cleanups: (() => void)[] = [];
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

/** A room that relays to everyone else, like the backend, and can lose messages. */
function createRoom() {
	type Client = {
		doc: Y.Doc;
		sync: ReturnType<typeof createCollabSync>;
		code: Y.Text;
	};
	const clients: Client[] = [];
	const queue: (() => void)[] = [];
	const room = {
		online: true,
		join: () => join(),
		deliver() {
			while (queue.length) queue.shift()!();
		},
	};
	function join(): Client {
		const doc = new Y.Doc();
		const awareness = new Awareness(doc);
		const sync = createCollabSync(doc, awareness, (message) => {
			if (!room.online) return;
			clients
				.filter((other) => other !== client)
				.forEach((other) => queue.push(() => other.sync.receive(message)));
		});
		const client = { doc, sync, code: getCode(doc) };
		clients.push(client);
		cleanups.push(() => {
			sync.destroy();
			awareness.destroy();
			doc.destroy();
		});
		return client;
	}
	return room;
}

describe("createCollabSync", () => {
	it("keeps both edits when two people type at the same time", () => {
		const room = createRoom();
		const [a, b] = [room.join(), room.join()];
		a.code.insert(0, "one\ntwo\n");
		room.deliver();

		a.code.insert(0, "A ");
		b.code.insert(b.code.length, "B");
		room.deliver();

		expect(a.code.toString()).toBe("A one\ntwo\nB");
		expect(b.code.toString()).toBe(a.code.toString());
	});

	it("gives a late joiner the code and the language", () => {
		const room = createRoom();
		const a = room.join();
		a.code.insert(0, "hello");
		getSettings(a.doc).set("language", "python");
		room.deliver();

		const b = room.join();
		b.sync.requestSync();
		room.deliver();
		expect(b.code.toString()).toBe("hello");
		expect(getSettings(b.doc).get("language")).toBe("python");
	});

	it("recovers inserts and deletes that were lost on the way", () => {
		const room = createRoom();
		const [a, b] = [room.join(), room.join()];
		a.code.insert(0, "hello world");
		room.deliver();

		room.online = false;
		a.code.delete(0, 6);
		b.code.insert(b.code.length, "!");
		room.online = true;
		a.sync.requestSync();
		b.sync.requestSync();
		room.deliver();

		expect(a.code.toString()).toBe("world!");
		expect(b.code.toString()).toBe("world!");
	});

	it("stays quiet when everyone is already in step", () => {
		const room = createRoom();
		const [a, b] = [room.join(), room.join()];
		a.code.insert(0, "same");
		room.deliver();
		const onUpdate = vi.fn();
		a.doc.on("update", onUpdate);
		const receive = vi.spyOn(a.sync, "receive");
		a.sync.requestSync();
		room.deliver();
		expect(receive).not.toHaveBeenCalled();
		expect(b.code.toString()).toBe("same");
	});

	it("ignores malformed messages", () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const a = createRoom().join();
		a.code.insert(0, "safe");
		for (const bad of [
			null,
			"text",
			{ code: "old client" },
			{ type: "update", update: "x" },
			{ type: "update", update: new Uint8Array([255, 255, 255]) },
		]) {
			a.sync.receive(bad);
		}
		expect(a.code.toString()).toBe("safe");
		error.mockRestore();
	});
});

describe("join ids", () => {
	it("round-trips names, including ones with a #", () => {
		expect(fromJoinId(toJoinId("Dana #1", "abc"))).toBe("Dana #1");
		expect(fromJoinId(null)).toBe("Someone");
	});
});
