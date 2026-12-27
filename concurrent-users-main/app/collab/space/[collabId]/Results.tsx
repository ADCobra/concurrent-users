"use client";
import { useState } from "react";
import { Check, Lock, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { panelProps, Tabs } from "@/components/ui/tabs";
import type { CollabSession, Growth, Run, TestCase } from "@/lib/collab-session";
import { findLanguage } from "@/lib/languages";
import { useSharedText } from "@/lib/shared-text";
import { getInput } from "@/lib/space-doc";
import { cn } from "@/lib/utils";
import Speed from "./Speed";

type Tab = "tests" | "input" | "speed";

/** The tests, a place to try the program with any input, and for hosts how fast it is. */
export default function Results({
	session,
	tests,
	run,
	growth,
	canMeasureGrowth,
	isHost,
	canEdit,
	canRun,
	onEditTests,
	onMeasureGrowth,
	className,
}: {
	session: CollabSession;
	tests: TestCase[];
	run: Run | null;
	growth: Growth | null;
	canMeasureGrowth: boolean;
	isHost: boolean;
	canEdit: boolean;
	canRun: boolean;
	onEditTests: () => void;
	onMeasureGrowth: () => void;
	className?: string;
}) {
	const [chosenTab, setChosenTab] = useState<Tab | null>(null);
	const tab = chosenTab ?? (tests.length || isHost ? "tests" : "input");

	return (
		<section className={cn("panel flex flex-col overflow-hidden", className)}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b-2 p-2">
				<Tabs
					name="results"
					label="Results"
					current={tab}
					onChange={setChosenTab}
					tabs={[
						{ id: "tests", label: "Tests" },
						{ id: "input", label: "Input and output" },
						...(isHost
							? [{ id: "speed" as const, label: <>Speed <Lock className="h-3.5 w-3.5" aria-label="(only for hosts)" /></> }]
							: []),
					]}
				/>
				{tab !== "speed" && <Summary run={run} count={tests.length} />}
				{isHost && tab === "tests" && tests.length > 0 && (
					<Button size="sm" variant="ghost" className="ml-auto" onClick={onEditTests}>
						Edit tests
					</Button>
				)}
			</div>
			<div {...panelProps("results", tab)} className="min-h-0 flex-1 overflow-auto p-4">
				{!canRun ? (
					<p className="text-muted-foreground">Running code is turned off on this server.</p>
				) : tab === "speed" ? (
					<Speed
						growth={growth}
						canMeasure={canMeasureGrowth}
						isBusy={Boolean(run?.running || growth?.running)}
						onMeasure={onMeasureGrowth}
					/>
				) : tab === "input" ? (
					<InputAndOutput session={session} run={run} canEdit={canEdit} hasTests={tests.length > 0} />
				) : tests.length ? (
					<Tests tests={tests} run={run} />
				) : (
					<NoTests isHost={isHost} onEditTests={onEditTests} />
				)}
			</div>
		</section>
	);
}

/** How the last run went, in a few words. */
function Summary({ run, count }: { run: Run | null; count: number }) {
	if (!run) return null;
	const passed = run.tests.filter((test) => test.passed).length;
	const isDone = !run.running;
	return (
		<p role="status" className="flex items-center gap-2 text-sm">
			{count > 0 && (run.tests.length > 0 || isDone) && (
				<span
					className={cn(
						"rounded-md px-2 py-0.5 font-semibold tabular-nums",
						isDone && (passed === count ? "bg-[#cdeed3]" : "bg-[#ffd3cc]"),
					)}
				>
					{passed} of {count} passed
				</span>
			)}
			<span className="text-muted-foreground">
				{run.running ? `${run.by} is running it...` : `${run.by}'s ${findLanguage(run.language).label} run`}
			</span>
		</p>
	);
}

function NoTests({ isHost, onEditTests }: { isHost: boolean; onEditTests: () => void }) {
	if (!isHost) return <p className="text-muted-foreground">The host hasn&apos;t added any tests.</p>;
	return (
		<div className="max-w-md">
			<p className="text-muted-foreground">
				Add inputs and the output you expect, and Run shows which ones pass. You can hide some, so that
				people only see whether they passed.
			</p>
			<Button variant="secondary" className="mt-3" onClick={onEditTests}>Add tests</Button>
		</div>
	);
}

function Tests({ tests, run }: { tests: TestCase[]; run: Run | null }) {
	const [chosenId, setChosenId] = useState<string | null>(null);
	const isRunning = Boolean(run?.running);
	const [wasRunning, setWasRunning] = useState(isRunning);
	// Every run starts by showing the first test that fails, until someone picks another.
	if (isRunning !== wasRunning) {
		setWasRunning(isRunning);
		if (isRunning) setChosenId(null);
	}

	const resultOf = (id: string) => run?.tests.find((result) => result.id === id);
	const chosen =
		tests.find(({ id }) => id === chosenId) ??
		tests.find(({ id }) => resultOf(id)?.passed === false) ??
		tests[0];
	const result = resultOf(chosen.id);
	const isSecret = chosen.input === undefined;

	return (
		<div className="grid gap-4">
			{run?.error && <ErrorText>{run.error}</ErrorText>}
			<ul className="flex flex-wrap gap-1.5" aria-label="Tests">
				{tests.map(({ id, hidden }, i) => {
					const passed = resultOf(id)?.passed;
					return (
						<li key={id}>
							<button
								type="button"
								aria-pressed={id === chosen.id}
								onClick={() => setChosenId(id)}
								className={cn(
									"flex h-9 items-center gap-1.5 rounded-lg border-2 px-2.5 text-sm font-semibold transition-colors hover:border-ink",
									passed === true && "bg-[#cdeed3]",
									passed === false && "bg-[#ffd3cc]",
									id === chosen.id && "border-ink",
								)}
							>
								{passed === true && <Check className="h-4 w-4" aria-label="Passed:" />}
								{passed === false && <X className="h-4 w-4" aria-label="Failed:" />}
								Test {i + 1}
								{hidden && <Lock className="h-3.5 w-3.5" aria-label="(hidden)" />}
							</button>
						</li>
					);
				})}
			</ul>
			{isSecret ? (
				<p className="text-muted-foreground">
					This test is hidden, so you only see whether it passes.
				</p>
			) : (
				<div className="grid gap-3 md:grid-cols-3">
					<Output label="Input" text={chosen.input} />
					<Output label="Expected" text={chosen.expected} />
					<Output
						label="Got"
						text={result?.output}
						placeholder={isRunning ? "Running..." : run?.error ? "Didn't run" : "Not run yet"}
						style={result && (result.passed ? "bg-[#e3f5e6]" : "bg-[#ffe6e1]")}
					/>
				</div>
			)}
		</div>
	);
}

function InputAndOutput({
	session,
	run,
	canEdit,
	hasTests,
}: {
	session: CollabSession;
	run: Run | null;
	canEdit: boolean;
	hasTests: boolean;
}) {
	const [input, setInput] = useSharedText(getInput(session.doc));

	return (
		<div className="grid h-full gap-3 md:grid-cols-2">
			<div className="flex flex-col">
				<label htmlFor="input" className="mb-1 text-sm text-muted-foreground">Input</label>
				<textarea
					id="input"
					rows={4}
					readOnly={!canEdit}
					spellCheck={false}
					value={input}
					onChange={(e) => setInput(e.target.value)}
					placeholder="What the program reads, if anything"
					className="field code block w-full flex-1 resize-none p-3"
				/>
			</div>
			<Output
				label="Output"
				text={run?.running ? null : (run?.error ?? run?.output)}
				placeholder={
					run?.running
						? "Running..."
						: hasTests
							? "Type some input to also run the code with it."
							: "Press Run to see the output here."
				}
				style={!run?.running && (run?.ok === false || run?.error) ? "text-destructive" : undefined}
			/>
		</div>
	);
}

function Output({
	label,
	text,
	placeholder = "",
	style,
}: {
	label: string;
	text: string | null | undefined;
	placeholder?: string;
	style?: string;
}) {
	const isMissing = text === null || text === undefined;
	return (
		<div className="flex min-w-0 flex-col">
			<h2 className="mb-1 text-sm text-muted-foreground">{label}</h2>
			<pre
				className={cn(
					"code max-h-64 min-h-[3.25rem] flex-1 overflow-auto rounded-xl bg-stone p-3",
					style,
					isMissing && "font-sans text-sm text-muted-foreground",
				)}
			>
				{isMissing ? placeholder : text.trim() ? text : "(nothing)"}
			</pre>
		</div>
	);
}

const ErrorText = ({ children }: { children: string }) => (
	<pre className="code max-h-48 overflow-auto rounded-xl bg-[#ffe6e1] p-3 text-destructive">{children}</pre>
);
