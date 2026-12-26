"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDuration, timeLeft, type Timer } from "@/lib/timer";

type Change = { action: "start" | "pause" | "resume" | "clear"; minutes?: number };

export default function TimerControl({
	timer,
	clockOffset,
	isHost,
	onChange,
}: {
	timer: Timer | null;
	/** How far the server's clock is ahead of this one. */
	clockOffset: number;
	isHost: boolean;
	onChange: (change: Change) => void;
}) {
	const [now, setNow] = useState(() => Date.now());
	const [minutes, setMinutes] = useState("30");
	const isRunning = Boolean(timer?.endsAt);

	useEffect(() => {
		if (!isRunning) return;
		const interval = setInterval(() => setNow(Date.now()), 250);
		return () => clearInterval(interval);
	}, [isRunning]);

	if (!timer) {
		if (!isHost) return null;
		return (
			<form
				className="flex items-center gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					onChange({ action: "start", minutes: Number(minutes) });
				}}
			>
				<input
					type="number"
					min={1}
					max={1440}
					required
					aria-label="Timer length in minutes"
					value={minutes}
					onChange={(e) => setMinutes(e.target.value)}
					className="h-10 w-16 rounded-full border border-input bg-background text-center"
				/>
				<span className="text-sm text-muted-foreground">min</span>
				<Button type="submit" variant="secondary">Start timer</Button>
			</form>
		);
	}

	const left = timeLeft(timer, now + clockOffset);
	return (
		<div className="flex items-center gap-2">
			<span
				role="timer"
				className={cn(
					"text-2xl font-semibold tabular-nums tracking-[-0.04em]",
					left < 60_000 && "text-destructive",
				)}
			>
				{left === 0 ? "Time's up" : formatDuration(left)}
			</span>
			{!isRunning && left > 0 && (
				<span className="text-sm text-muted-foreground">paused</span>
			)}
			{isHost && (
				<>
					{left > 0 && (
						<Button
							size="sm"
							variant="secondary"
							onClick={() => onChange({ action: isRunning ? "pause" : "resume" })}
						>
							{isRunning ? "Pause" : "Resume"}
						</Button>
					)}
					<Button size="sm" variant="ghost" onClick={() => onChange({ action: "clear" })}>
						Clear
					</Button>
				</>
			)}
		</div>
	);
}
