"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import type { CollabSession, LibraryProblem } from "@/lib/collab-session";
import { cn } from "@/lib/utils";

const LOADING = "Loading...";
const FAILED = "Couldn't load the library. Close this and try again.";

/** Ready-made problems to pick from. */
export default function LibraryDialog({
	session,
	willReplace,
	onClose,
}: {
	session: CollabSession;
	/** The space already has a problem, tests or code. */
	willReplace: boolean;
	onClose: () => void;
}) {
	const [problems, setProblems] = useState<LibraryProblem[]>([]);
	const [chosenId, setChosenId] = useState("");
	const [message, setMessage] = useState(LOADING);
	const [isSaving, setSaving] = useState(false);
	const chosen = problems.find(({ id }) => id === chosenId) ?? problems[0];
	const levels = [...new Set(problems.map(({ level }) => level))];

	useEffect(() => {
		let stale = false;
		session.request<{ problems: LibraryProblem[] }>("library").then((reply) => {
			if (stale) return;
			setProblems(reply.problems ?? []);
			setMessage(reply.ok ? "" : FAILED);
		});
		return () => {
			stale = true;
		};
	}, [session]);

	async function handleUse() {
		setSaving(true);
		const error = await session.send("use-problem", { id: chosen.id });
		if (!error) return onClose();
		setSaving(false);
		setMessage("That didn't work. Please try again.");
	}

	if (!chosen) {
		return (
			<Dialog title="Problem library" onClose={onClose} className="max-w-4xl">
				<p role="status" className="px-6 pb-10 pt-4">{message}</p>
			</Dialog>
		);
	}

	const hiddenCount = chosen.tests.filter((test) => test.hidden).length;
	return (
		<Dialog title="Problem library" onClose={onClose} className="h-[720px] max-w-4xl">
			<div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] border-t-2 md:grid-cols-[300px_1fr] md:grid-rows-1">
				<div className="overflow-auto border-b-2 p-3 md:border-b-0 md:border-r-2">
					{levels.map((level) => (
						<section key={level} aria-label={level} className="mb-4 last:mb-0">
							<h3 className="eyebrow px-3 pb-1 pt-2">{level}</h3>
							<ul>
								{problems.filter((problem) => problem.level === level).map(({ id, title, topic }) => (
									<li key={id}>
										<button
											type="button"
											aria-pressed={id === chosen.id}
											onClick={() => setChosenId(id)}
											className={cn(
												"w-full rounded-lg px-3 py-2 text-left leading-tight transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
												id === chosen.id ? "bg-ink text-paper" : "hover:bg-accent",
											)}
										>
											<span className="block font-semibold">{title}</span>
											<span className="text-sm opacity-70">{topic}</span>
										</button>
									</li>
								))}
							</ul>
						</section>
					))}
				</div>
				<div className="flex min-h-0 flex-col bg-card">
					<section
						key={chosen.id}
						tabIndex={0}
						aria-label={chosen.title}
						className="min-h-0 flex-1 overflow-auto p-6 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring"
					>
						<h3 className="display text-[2.5rem]">{chosen.title}</h3>
						<p className="mt-4 whitespace-pre-wrap leading-relaxed">{chosen.text}</p>
						<h4 className="eyebrow mt-6">First test</h4>
						<div className="mt-2 grid gap-2 sm:grid-cols-2">
							<pre className="code overflow-auto rounded-xl bg-stone p-3">{chosen.tests[0].input}</pre>
							<pre className="code overflow-auto rounded-xl bg-stone p-3">{chosen.tests[0].expected}</pre>
						</div>
						<p className="mt-4 text-sm text-muted-foreground">
							Comes with starter code in every language and {chosen.tests.length} tests, {hiddenCount} of
							them hidden. The same library is open to anyone who starts a space, so change the hidden
							tests if that matters to you.
						</p>
					</section>
					<div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t-2 px-6 py-4">
						<Button disabled={isSaving} onClick={handleUse}>Use this problem</Button>
						<p role="status" className={cn("text-sm", message ? "text-destructive" : "text-muted-foreground")}>
							{message || (willReplace && "Replaces the current problem, tests and code.")}
						</p>
					</div>
				</div>
			</div>
		</Dialog>
	);
}
