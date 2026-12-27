"use client";
import { useState } from "react";
import { BookOpen, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { splitProblem } from "@/lib/problem";
import { cn } from "@/lib/utils";

/** The question being worked on. The host writes or picks it, and everyone reads it. */
export default function Problem({
	problem,
	isHost,
	onSave,
	onOpenLibrary,
	className,
}: {
	problem: string;
	isHost: boolean;
	/** Resolves to whether it worked. */
	onSave: (problem: string) => Promise<boolean>;
	onOpenLibrary: () => void;
	className?: string;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const { title, text } = splitProblem(problem);

	if (draft !== null) {
		return (
			<form
				className={cn("panel flex flex-col p-5", className)}
				onSubmit={async (e) => {
					e.preventDefault();
					if (await onSave(draft)) setDraft(null);
				}}
			>
				<label htmlFor="problem" className="eyebrow">Problem</label>
				<textarea
					id="problem"
					autoFocus
					rows={9}
					maxLength={20_000}
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					placeholder={"A short title\n\nThen the problem, with an example or two."}
					className="field mt-3 w-full resize-y p-3 leading-relaxed"
				/>
				<div className="mt-3 flex gap-2">
					<Button type="submit">Save</Button>
					<Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
				</div>
			</form>
		);
	}

	if (!problem) {
		if (!isHost) return null;
		return (
			<section className={cn("panel p-5", className)}>
				<h2 className="heading">What are you working on?</h2>
				<p className="mt-1.5 text-sm text-muted-foreground">
					Problems from the library come with tests and starter code.
				</p>
				<div className="mt-4 flex flex-wrap gap-2">
					<Button onClick={onOpenLibrary}>
						<BookOpen className="h-4 w-4" aria-hidden />
						Pick a problem
					</Button>
					<Button variant="secondary" onClick={() => setDraft("")}>Write your own</Button>
				</div>
			</section>
		);
	}

	return (
		<section className={cn("panel flex min-h-0 flex-col pt-4", className)}>
			<div className="flex items-center justify-between gap-2 px-5">
				<h2 className="eyebrow">Problem</h2>
				{isHost && (
					<div className="-mr-2 flex gap-1">
						<Button size="sm" variant="ghost" onClick={onOpenLibrary}>
							<BookOpen className="h-3.5 w-3.5" aria-hidden />
							Library
						</Button>
						<Button size="sm" variant="ghost" onClick={() => setDraft(problem)}>
							<Pencil className="h-3.5 w-3.5" aria-hidden />
							Edit
						</Button>
					</div>
				)}
			</div>
			<div tabIndex={0} aria-label="Problem text" role="region" className="mt-1 min-h-0 overflow-auto px-5 pb-5">
				{title && <p className="heading text-[1.75rem]">{title}</p>}
				{text && (
					<p className="mt-2.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{text}</p>
				)}
			</div>
		</section>
	);
}
