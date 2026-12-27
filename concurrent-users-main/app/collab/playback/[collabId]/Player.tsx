"use client";
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { LogoMark } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { findLanguage } from "@/lib/languages";
import { createReplay, stepsDone, type Step } from "@/lib/playback";
import { formatDuration } from "@/lib/timer";
import { cn } from "@/lib/utils";

const CodeViewer = dynamic(() => import("./CodeViewer"), {
	ssr: false,
	loading: () => <p className="p-6 text-muted-foreground">Loading the editor...</p>,
});

const TICK_MS = 50;
const SPEEDS = [1, 2, 5, 10];

function describeRun(data: NonNullable<Step["data"]>) {
	const tests = (data.tests ?? []) as { passed: boolean }[];
	const passed = tests.filter((test) => test.passed).length;
	return [
		tests.length && `${passed} of ${tests.length} tests passed`,
		data.error || data.output,
	].filter(Boolean).join("\n");
}

function describe({ kind, data }: Step) {
	switch (kind) {
		case "chat":
			return { title: String(data?.name), text: String(data?.text) };
		case "run":
			return {
				title: `${data?.by} ran the ${findLanguage(data?.language).label} code`,
				text: describeRun(data ?? {}),
				mono: true,
			};
		case "problem":
			return { title: "The problem changed", text: String(data?.problem) };
		case "tests":
			return { title: `The tests changed. There are ${data?.count} now, ${data?.hidden} of them hidden.` };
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
	const latest = notes.findLastIndex((step) => step.offset <= position);
	const current = steps[Math.max(0, done - 1)];

	function togglePlay() {
		if (atEnd) setPosition(0);
		setPlaying(atEnd || !isPlaying);
	}

	return (
		<div className="flex min-h-screen flex-col gap-2 p-2 lg:h-screen">
			<header className="panel flex items-center gap-3 px-4 py-2.5">
				<LogoMark className="h-8 w-8" />
				<div className="mr-auto">
					<h1 className="text-lg font-bold leading-tight tracking-[-0.03em]">Replay</h1>
					<p className="text-xs text-muted-foreground">
						{new Date(current.at).toLocaleString([], { dateStyle: "medium", timeStyle: "medium" })}
					</p>
				</div>
				<Button variant="secondary" asChild>
					<Link href={`/collab/space/${collabId}`}>Go to the space</Link>
				</Button>
			</header>

			<main className="flex min-h-0 flex-1 flex-col gap-2">
				<div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-[minmax(0,1fr)_400px]">
					<div className="flex min-h-0 flex-col gap-2">
						<div className="h-[60vh] min-h-0 overflow-hidden rounded-2xl border-2 bg-card lg:h-auto lg:flex-1">
							<CodeViewer code={code} lang={lang.id} />
						</div>
						{input && (
							<div className="panel px-5 py-3">
								<h2 className="text-sm text-muted-foreground">Input</h2>
								<pre className="code max-h-24 overflow-auto">{input}</pre>
							</div>
						)}
					</div>
					<ol className="panel min-h-[240px] overflow-auto px-5 py-2" aria-label="What happened">
						{notes.map((step, i) => {
							const { title, text, mono } = describe(step) ?? {};
							return (
								<li key={i} className="border-b-2 py-3 last:border-0">
									<button
										type="button"
										className="w-full text-left"
										onClick={() => setPosition(step.offset)}
									>
										<span
											className={cn(
												"flex items-start justify-between gap-3 text-[15px] font-semibold leading-snug",
												i > latest && "font-medium text-muted-foreground",
											)}
										>
											{title}
											<span
												className={cn(
													"-my-0.5 -mr-1.5 rounded-md px-1.5 py-0.5 font-medium tabular-nums",
													i === latest ? "bg-lilac" : "text-muted-foreground",
												)}
											>
												{formatDuration(step.offset)}
											</span>
										</span>
										{text && (
											<span
												className={cn(
													"mt-1 line-clamp-5 whitespace-pre-wrap break-words text-sm text-muted-foreground",
													mono && "font-mono text-xs",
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

				<div className="flex flex-wrap items-center gap-4 rounded-2xl bg-ink px-4 py-2.5 text-paper">
					<Button size="icon" aria-label={isPlaying && !atEnd ? "Pause" : "Play"} onClick={togglePlay}>
						{isPlaying && !atEnd ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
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
						className="h-1 min-w-32 flex-1 accent-lilac"
					/>
					<div className="flex gap-1" role="group" aria-label="Speed">
						{SPEEDS.map((option) => (
							<button
								key={option}
								type="button"
								aria-pressed={speed === option}
								onClick={() => setSpeed(option)}
								className={cn(
									"rounded-md px-3 py-1 text-sm font-medium",
									speed === option ? "bg-paper text-ink" : "text-paper/70 hover:text-paper",
								)}
							>
								{option}x
							</button>
						))}
					</div>
				</div>
			</main>
		</div>
	);
}
