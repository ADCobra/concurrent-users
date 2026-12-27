import { useEffect, useState } from "react";
import type { CollabSession } from "./collab-session";
import { joinVoiceCall, type VoiceCall } from "./voice-call";

/** This person's part in the space's voice call. */
export function useVoiceCall(
	session: CollabSession | null,
	/** Tells the person why they aren't in the call. Has to be the same function every time. */
	onProblem: (reason: string) => void,
) {
	/** Stays set while the session is replaced, so that the call comes back with the new one. */
	const [isWanted, setWanted] = useState(false);
	const [voice, setVoice] = useState<VoiceCall | null>(null);
	const [isMuted, setMuted] = useState(false);
	/** Connections, with "me" for this one. */
	const [speaking, setSpeaking] = useState<string[]>([]);
	const [unreachable, setUnreachable] = useState<string[]>([]);

	useEffect(() => {
		if (!session || !isWanted) return;
		let isOver = false;
		let joined: VoiceCall | null = null;
		const giveUp = (reason: string) => {
			if (isOver) return;
			setWanted(false);
			onProblem(reason);
		};
		joinVoiceCall(session, {
			onSpeaking: setSpeaking,
			onUnreachable: setUnreachable,
			onEnded: giveUp,
		}).then(
			(call) => {
				if (isOver) return call.leave();
				joined = call;
				setVoice(call);
			},
			(e: Error) => giveUp(e.message),
		);
		return () => {
			isOver = true;
			joined?.leave();
			setVoice(null);
			setSpeaking([]);
			setUnreachable([]);
		};
	}, [session, isWanted, onProblem]);

	useEffect(() => voice?.setMuted(isMuted), [voice, isMuted]);

	return {
		status: voice ? "in" : isWanted ? "joining" : "out",
		isMuted,
		speaking,
		unreachable,
		join() {
			setMuted(false);
			setWanted(true);
		},
		leave: () => setWanted(false),
		toggleMute: () => setMuted((muted) => !muted),
	} as const;
}

export type VoiceControls = ReturnType<typeof useVoiceCall>;
