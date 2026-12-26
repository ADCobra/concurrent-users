"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import Logo from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { findLanguage } from "@/lib/languages";
import { createReplay, stepsDone, type Step } from "@/lib/playback";
import { formatDuration } from "@/lib/timer";
import { cn } from "@/lib/utils";

const CodeViewer = dynamic(() => import("./CodeViewer"), {
	ssr: false,
	loading: () => <p className="p-6 text-white/60">Loading editor...</p>,
});

const TICK_MS = 50;
const SPEEDS = [1, 2, 5, 10];

function describe({ kind, data }: Step) {
	switch (kind) {
		case "chat":
			return { title: String(data?.name), text: String(data?.text) };
		case "run":
			return {
				title: `${data?.by} ran the ${findLanguage(data?.language).label} code`,
				text: String(data?.output),
				mono: true,
			};
		case "problem":
			return { title: "The problem changed", text: String(data?.problem) };
		case "joined":
			return { title: `${data?.name} joined` };
		case "left":
			return { title: `${data?.name} left` };
		case "removed":
			return { title: `${data?.name} was removed` };
	}
}

export default function Player({ collabId, steps }: { collabId: string; steps: Step[] }) {
	const length = steps[steps.length - 1].offset;
	const [position, setPosition] = useState(0);
	const [isPlaying, setPlaying] = useState(false);
	const [speed, setSpeed] = useState(1);
	const atEnd = position >= length;

	useEffect(() => {
		if (!isPlaying || atEnd) return;
		const interval = setInterval(
			() => setPosition((now) => Math.min(length, now + TICK_MS * speed)),
			TICK_MS,
		);
		return () => clearInterval(interval);
	}, [isPlaying, atEnd, speed, length]);

	const codeAfter = useMemo(() => createReplay(steps), [steps]);
	const done = stepsDone(steps, position);
	const { code, input, language } = useMemo(() => codeAfter(done), [codeAfter, done]);
	const lang = findLanguage(language);
	const notes = steps.filter((step) => step.kind !== "edit");
	const current = steps[Math.max(0, done - 1)];

	function togglePlay() {
		if (atEnd) setPosition(0);
		setPlaying(atEnd || !isPlaying);
	}

	return (
		<div className="flex min-h-screen flex-col gap-1.5 p-1.5 lg:h-screen">
			<header className="panel flex items-center gap-5 px-5 py-3">
				<Logo className="h-8 w-8" />
				<div className="mr-auto">
					<h1 className="text-lg font-semibold leading-tight tracking-[-0.04em]">Replay</h1>
					<p className="text-xs text-muted-foreground">
						{new Date(current.at).toLocaleString([], { dateStyle: "medium", timeStyle: "medium" })}
					</p>
				</div>
				<Button asChild>
					<Link href={`/collab/space/${collabId}`}>Go to the space</Link>
				</Button>
			</header>

			<div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1.5 lg:grid-cols-[minmax(0,1fr)_380px]">
				<div className="flex min-h-0 flex-col gap-1.5">
					<div className="h-[60vh] min-h-0 overflow-hidden rounded-[28px] bg-[#0a0a0a] lg:h-auto lg:flex-1">
						<CodeViewer code={code} lang={lang.id} />
					</div>
					{input && (
						<div className="panel px-5 py-3">
							<h2 className="text-sm text-muted-foreground">Input</h2>
							<pre className="max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[13px] tracking-normal">{input}</pre>
						</div>
					)}
				</div>
				<ol className="panel min-h-[240px] overflow-auto p-5" aria-label="What happened">
					{notes.map((step, i) => {
						const { title, text, mono } = describe(step) ?? {};
						const isPast = step.offset <= position;
						return (
							<li key={i} className={cn("border-b py-3 last:border-0", !isPast && "opacity-40")}>
								<button
									type="button"
									className="w-full text-left"
									onClick={() => setPosition(step.offset)}
								>
									<span className="flex justify-between gap-3 text-sm font-semibold">
										{title}
										<span className="font-medium tabular-nums text-muted-foreground">
											{formatDuration(step.offset)}
										</span>
									</span>
									{text && (
										<span
											className={cn(
												"mt-1 block max-h-28 overflow-hidden whitespace-pre-wrap break-words text-sm text-muted-foreground",
												mono && "font-mono text-xs tracking-normal",
											)}
										>
											{text}
										</span>
									)}
								</button>
							</li>
						);
					})}
				</ol>
			</div>

			<div className="flex flex-wrap items-center gap-4 rounded-[28px] bg-black px-5 py-3 text-white">
				<Button
					size="icon"
					variant="light"
					aria-label={isPlaying && !atEnd ? "Pause" : "Play"}
					onClick={togglePlay}
				>
					{isPlaying && !atEnd ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
				</Button>
				<span className="w-24 text-sm tabular-nums">
					{formatDuration(position)} / {formatDuration(length)}
				</span>
				<input
					type="range"
					min={0}
					max={length}
					value={position}
					aria-label="Position in the replay"
					onChange={(e) => setPosition(Number(e.target.value))}
					className="h-1 min-w-32 flex-1 accent-white"
				/>
				<div className="flex gap-1" role="group" aria-label="Speed">
					{SPEEDS.map((option) => (
						<button
							key={option}
							type="button"
							aria-pressed={speed === option}
							onClick={() => setSpeed(option)}
							className={cn(
								"rounded-full px-3 py-1 text-sm",
								speed === option ? "bg-white text-black" : "text-white/70 hover:text-white",
							)}
						>
							{option}x
						</button>
					))}
				</div>
			</div>
		</div>
	);
}
