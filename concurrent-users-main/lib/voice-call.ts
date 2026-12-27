import type { CollabSession, SpaceState } from "./collab-session";

type Signal = {
	description?: RTCSessionDescriptionInit;
	candidate?: RTCIceCandidateInit;
};
type Connection = {
	pc: RTCPeerConnection;
	audio: HTMLAudioElement;
	/** Signals are handled one at a time, because each step has to finish first. */
	queue: Promise<void>;
};

const TRIES = 3;
const LEVEL_CHECK_MS = 150;
/** How loud speech has to be, from 0 to 1. Quiet rooms are well under this. */
const SPEAKING_LEVEL = 0.015;

const MICROPHONE_ERRORS: Record<string, string> = {
	NotAllowedError: "Your browser is blocking the microphone. Allow it for this site, then try again.",
	NotFoundError: "No microphone found. Plug one in, then try again.",
	NotReadableError: "Another app is using your microphone. Close it, then try again.",
};
const JOIN_ERRORS: Record<string, string> = {
	"call-full": "The call is full.",
	offline: "You're offline. Try again when you're connected.",
};
const describeJoinError = (error: string) =>
	JOIN_ERRORS[error] ?? "Couldn't join the call. Please try again.";

async function openMicrophone() {
	// Browsers only offer the microphone to pages served over HTTPS, or from this computer.
	if (!navigator.mediaDevices) {
		throw new Error("Voice calls need a secure connection. Open the site with https.");
	}
	try {
		return await navigator.mediaDevices.getUserMedia({
			audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
		});
	} catch (e) {
		throw new Error(
			MICROPHONE_ERRORS[(e as DOMException).name] ?? "Couldn't use your microphone.",
		);
	}
}

/** Watches how loud each person is. */
function createLevelMeter(onChange: (speaking: string[]) => void) {
	const context = new AudioContext();
	const meters = new Map<string, AnalyserNode>();
	const samples = new Float32Array(512);
	let last = "";

	const timer = setInterval(() => {
		const speaking = [...meters]
			.filter(([, meter]) => {
				meter.getFloatTimeDomainData(samples);
				const power = samples.reduce((sum, sample) => sum + sample * sample, 0);
				return Math.sqrt(power / samples.length) > SPEAKING_LEVEL;
			})
			.map(([id]) => id);
		if (speaking.join() === last) return;
		last = speaking.join();
		onChange(speaking);
	}, LEVEL_CHECK_MS);

	return {
		add(id: string, stream: MediaStream) {
			const meter = context.createAnalyser();
			meter.fftSize = samples.length;
			context.createMediaStreamSource(stream).connect(meter);
			meters.set(id, meter);
		},
		remove: (id: string) => meters.delete(id),
		stop() {
			clearInterval(timer);
			void context.close();
		},
	};
}

export type VoiceCall = Awaited<ReturnType<typeof joinVoiceCall>>;

/**
 * Joins the space's voice call. Sound goes straight between browsers, with one connection
 * to each other person. The backend passes on the messages that set those up.
 *
 * Rejects with an Error whose message is for the person.
 */
export async function joinVoiceCall(
	session: CollabSession,
	handlers: {
		/** The connections that are speaking right now, with "me" for this one. */
		onSpeaking: (ids: string[]) => void;
		/** The connections that couldn't be reached. */
		onUnreachable: (ids: string[]) => void;
		/** The call is over, for a reason to show the person. */
		onEnded: (reason: string) => void;
	},
) {
	const { socket } = session;
	const microphone = await openMicrophone();
	const connections = new Map<string, Connection>();
	const unreachable = new Set<string>();
	let iceServers: RTCIceServer[] = [];
	let isMuted = false;
	let isEntering = false;
	let isOver = false;
	/** The backend knows people in the call by their connection, which changes when it drops. */
	let enteredAs: string | undefined;

	const meter = createLevelMeter(handlers.onSpeaking);
	meter.add("me", microphone);
	microphone.getAudioTracks()[0].addEventListener("ended", () =>
		end("Your microphone was unplugged, so you left the call."),
	);

	const signal = (to: string, message: Signal) =>
		socket.emit("call-signal", { to, signal: message });
	const setUnreachable = (id: string, value: boolean) => {
		if (value) unreachable.add(id);
		else unreachable.delete(id);
		handlers.onUnreachable([...unreachable]);
	};

	/** The person who joined later is the caller, so the two never call each other at once. */
	function connect(id: string, isCaller: boolean) {
		const pc = new RTCPeerConnection({ iceServers });
		const audio = new Audio();
		let tries = 0;
		pc.addEventListener("icecandidate", ({ candidate }) => {
			if (candidate) signal(id, { candidate: candidate.toJSON() });
		});
		pc.addEventListener("track", ({ streams: [stream] }) => {
			audio.srcObject = stream;
			audio.play().catch(() => {}); // Rejects when the call ends before it starts.
			meter.add(id, stream);
		});
		pc.addEventListener("connectionstatechange", () => {
			if (pc.connectionState === "connected") {
				tries = 0;
				setUnreachable(id, false);
			}
			if (pc.connectionState !== "failed") return;
			if (++tries >= TRIES) setUnreachable(id, true);
			else if (isCaller) pc.restartIce();
		});
		pc.addEventListener("negotiationneeded", async () => {
			if (!isCaller) return;
			await pc.setLocalDescription();
			signal(id, { description: pc.localDescription!.toJSON() });
		});
		microphone.getTracks().forEach((track) => pc.addTrack(track, microphone));

		const connection = { pc, audio, queue: Promise.resolve() };
		connections.set(id, connection);
		return connection;
	}

	function disconnect(id: string) {
		const connection = connections.get(id);
		if (!connection) return;
		connections.delete(id);
		connection.pc.close();
		connection.audio.srcObject = null;
		meter.remove(id);
		if (unreachable.has(id)) setUnreachable(id, false);
	}

	async function handleSignal(id: string, pc: RTCPeerConnection, message: Signal) {
		if (message.candidate) await pc.addIceCandidate(message.candidate);
		if (!message.description) return;
		await pc.setRemoteDescription(message.description);
		if (message.description.type !== "offer") return;
		await pc.setLocalDescription();
		signal(id, { description: pc.localDescription!.toJSON() });
	}
	const receive = ({ from, signal: message }: { from: string; signal: Signal }) => {
		const connection = connections.get(from) ?? connect(from, false);
		connection.queue = connection.queue
			.then(() => handleSignal(from, connection.pc, message))
			.catch((e) => {
				if (connections.has(from)) console.error("A call message didn't work:", e);
			});
	};
	socket.on("call-signal", receive);

	/** Calls everyone in the call. Resolves to an error code, or null if it worked. */
	async function enter() {
		isEntering = true;
		keepOnly([]);
		const reply = await session.request<{ peers: string[]; iceServers: RTCIceServer[] }>(
			"call-join",
		);
		isEntering = false;
		if (isOver) return null;
		if (!reply.ok) return reply.error ?? "";
		enteredAs = socket.id;
		iceServers = reply.iceServers ?? [];
		reply.peers?.forEach((id) => connect(id, true));
		if (isMuted) void session.send("call-mute", { muted: true });
		return null;
	}

	/** Hangs up on everyone who isn't in this list. */
	function keepOnly(ids: string[]) {
		[...connections.keys()].filter((id) => !ids.includes(id)).forEach(disconnect);
	}

	const follow = async ({ call }: SpaceState) => {
		const ids = call.map(({ id }) => id);
		if (ids.includes(socket.id!)) {
			keepOnly(ids);
		} else if (!isEntering && enteredAs === socket.id) {
			end("You joined the call somewhere else, so you left it here.");
		} else if (!isEntering) {
			// The connection to the backend is back, so join again. If it drops once more, the
			// next try is when it's back again.
			const error = await enter();
			if (error !== null && error !== "offline") end(describeJoinError(error));
		}
	};

	function stop() {
		isOver = true;
		socket.off("call-signal", receive);
		socket.off("state", follow);
		keepOnly([]);
		meter.stop();
		microphone.getTracks().forEach((track) => track.stop());
	}
	function leave() {
		if (isOver) return;
		stop();
		void session.send("call-leave");
	}
	function end(reason: string) {
		leave();
		handlers.onEnded(reason);
	}

	const error = await enter();
	if (error !== null) {
		stop();
		throw new Error(describeJoinError(error));
	}
	socket.on("state", follow);

	return {
		leave,
		setMuted(muted: boolean) {
			if (muted === isMuted) return;
			isMuted = muted;
			microphone.getTracks().forEach((track) => (track.enabled = !muted));
			void session.send("call-mute", { muted });
		},
	};
}
