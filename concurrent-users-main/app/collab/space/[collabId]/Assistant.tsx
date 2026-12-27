"use client";
import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	describeAssistantError,
	toScore,
	useAnswers,
	type Answer,
	type AssistantControls,
	type DraftScore,
} from "@/lib/assistant";
import type { CollabSession } from "@/lib/collab-session";
import { AREAS, SCORES } from "@/lib/scorecard";
import { useSharedMap } from "@/lib/shared-map";
import { getScorecard } from "@/lib/space-doc";

/** Ideas from an AI model, for hosts only. Nothing happens with them until a host does something. */
export default function Assistant({
	session,
	controls,
}: {
	session: CollabSession;
	controls: AssistantControls;
}) {
	const { asking, error, ask } = controls;
	const answers = useAnswers(session);
	const [model, setModel] = useState("");
	const [isDown, setDown] = useState(false);

	useEffect(() => {
		let isCurrent = true;
		void session.request<{ model: string }>("assistant-info").then((reply) => {
			if (!isCurrent) return;
			setModel(reply.model ?? "");
			setDown(!reply.ok);
		});
		return () => {
			isCurrent = false;
		};
	}, [session]);

	const newest = [answers.questions, answers.scorecard]
		.filter((answer) => answer !== undefined)
		.sort((a, b) => b.at - a.at)[0];

	return (
		<div className="flex h-full flex-col gap-5 overflow-auto px-5 pb-5">
			<p className="text-sm leading-snug text-muted-foreground">
				{model
					? `This sends the problem, the code and the test results to ${model}. It leaves out names, chat and your notes. It can be wrong, so check what it says.`
					: isDown
						? describeAssistantError("assistant-down")
						: "Looking for the assistant..."}
			</p>
			<p role="status" className="-my-2 text-sm text-destructive empty:hidden">{error}</p>
			{newest && newest.warnings.length > 0 && <Warnings warnings={newest.warnings} />}

			<Section
				title="Questions to ask"
				action={answers.questions ? "Suggest new ones" : "Suggest questions"}
				answer={answers.questions}
				isAsking={asking === "questions"}
				isDisabled={Boolean(asking) || !model}
				onAsk={() => ask("questions")}
			>
				<ol className="grid gap-4">
					{answers.questions?.questions.map(({ question, reason, evidence }) => (
						<li key={question} className="grid gap-1.5">
							<p className="font-semibold leading-snug">{question}</p>
							<p className="text-sm leading-snug text-muted-foreground">{reason}</p>
							<Evidence text={evidence} />
						</li>
					))}
				</ol>
			</Section>

			<Section
				title="Scorecard draft"
				action={answers.scorecard ? "Draft it again" : "Draft the scorecard"}
				answer={answers.scorecard}
				isAsking={asking === "scorecard"}
				isDisabled={Boolean(asking) || !model}
				onAsk={() => ask("scorecard")}
			>
				<ul className="grid gap-4">
					{answers.scorecard?.scores.map((draft) => (
						<Draft key={draft.area} draft={draft} session={session} />
					))}
				</ul>
				<p className="text-sm leading-snug text-muted-foreground">
					Communication and your recommendation are up to you. The assistant didn&apos;t hear the
					conversation.
				</p>
			</Section>
		</div>
	);
}

function Section({
	title,
	action,
	answer,
	isAsking,
	isDisabled,
	onAsk,
	children,
}: {
	title: string;
	action: string;
	answer: Answer | undefined;
	isAsking: boolean;
	isDisabled: boolean;
	onAsk: () => void;
	children: React.ReactNode;
}) {
	return (
		<section className="grid gap-3 border-t-2 pt-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="font-semibold">{title}</h2>
				<Button size="sm" variant="secondary" disabled={isDisabled} onClick={onAsk}>
					{isAsking ? "Reading the code..." : action}
				</Button>
			</div>
			{answer && (
				<>
					{children}
					<p className="text-xs text-muted-foreground">
						From {answer.model} at{" "}
						{new Date(answer.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}, about
						the code as it was then.
					</p>
				</>
			)}
		</section>
	);
}

function Draft({ draft, session }: { draft: DraftScore; session: CollabSession }) {
	const scorecard = getScorecard(session.hostDoc);
	const scores = useSharedMap(scorecard);
	const label = AREAS.find(({ id }) => id === draft.area)?.label ?? draft.area;
	const score = toScore(draft.rating);
	const isUsed = scores[draft.area] === score;

	return (
		<li className="grid gap-1.5">
			<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<h3 className="font-semibold leading-snug">{label}</h3>
				<span className="mr-auto rounded-md bg-stone px-2 py-0.5 text-sm font-semibold">
					{score ? `${score}: ${SCORES[score - 1]}` : "Can't tell"}
				</span>
				{score !== null && (
					<Button
						size="sm"
						variant="ghost"
						className="-my-1 -mr-2 px-2 underline underline-offset-4"
						disabled={isUsed}
						aria-label={isUsed ? `${label}: this is your score` : `Use this score for ${label}`}
						onClick={() => scorecard.set(draft.area, score)}
					>
						{isUsed ? "In your notes" : "Use this score"}
					</Button>
				)}
			</div>
			<p className="text-sm leading-snug text-muted-foreground">{draft.reason}</p>
			<Evidence text={draft.evidence} />
		</li>
	);
}

function Evidence({ text }: { text: string }) {
	if (!text.trim()) return null;
	return (
		<pre tabIndex={0} aria-label="From the code" className="code max-h-32 overflow-auto rounded-lg bg-stone px-3 py-2 text-xs">
			{text}
		</pre>
	);
}

/** Someone may have tried to talk the model into a better score. */
function Warnings({ warnings }: { warnings: Answer["warnings"] }) {
	return (
		<div className="grid gap-2 rounded-xl border-2 border-ink bg-[#ffd9c4] p-3 text-sm">
			<p className="flex items-center gap-2 font-semibold leading-snug">
				<TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
				Some of the code seems written for an AI
			</p>
			<ul className="grid gap-1">
				{warnings.map(({ line, text }) => (
					<li key={line}>
						Line {line}: <code className="break-words">{text}</code>
					</li>
				))}
			</ul>
		</div>
	);
}
