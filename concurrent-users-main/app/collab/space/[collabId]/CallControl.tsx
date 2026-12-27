"use client";
import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { VoiceControls } from "@/lib/use-voice-call";

/** Joins and leaves the voice call. */
export default function CallControl({
	voice,
	count,
	disabled,
}: {
	voice: VoiceControls;
	/** How many people are in the call. */
	count: number;
	disabled: boolean;
}) {
	const { status, isMuted } = voice;

	if (status !== "in") {
		return (
			<Button variant="secondary" disabled={disabled || status === "joining"} onClick={voice.join}>
				<Phone className="hidden h-4 w-4 sm:block" aria-hidden />
				{status === "joining" ? "Joining..." : count ? `Join call (${count})` : "Start call"}
			</Button>
		);
	}
	return (
		<div role="group" aria-label="Voice call" className="flex h-10 items-center rounded-lg border-2 border-ink bg-[#cfe6d6] pl-3">
			<span className="mr-1 whitespace-nowrap text-sm font-semibold tabular-nums">
				{count}
				<span className="sr-only sm:not-sr-only"> in the call</span>
			</span>
			<Button
				size="icon-sm"
				variant="ghost"
				aria-label={isMuted ? "Unmute" : "Mute"}
				className="hover:bg-ink/10"
				onClick={voice.toggleMute}
			>
				{isMuted ? <MicOff className="h-4 w-4 text-destructive" /> : <Mic className="h-4 w-4" />}
			</Button>
			<Button
				size="icon-sm"
				variant="ghost"
				aria-label="Leave the call"
				className="hover:bg-ink/10"
				onClick={voice.leave}
			>
				<PhoneOff className="h-4 w-4" />
			</Button>
		</div>
	);
}
