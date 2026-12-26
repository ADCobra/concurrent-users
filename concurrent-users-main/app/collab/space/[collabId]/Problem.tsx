"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The question being worked on. The host writes it and everyone reads it. */
export default function Problem({
	problem,
	isHost,
	onSave,
}: {
	problem: string;
	isHost: boolean;
	onSave: (problem: string) => Promise<boolean>;
}) {
	const [draft, setDraft] = useState<string | null>(null);
	const [isOpen, setOpen] = useState(true);

	if (!problem && !isHost) return null;

	if (draft !== null) {
		return (
			<form
				className="panel p-5"
				onSubmit={async (e) => {
					e.preventDefault();
					if (await onSave(draft)) setDraft(null);
				}}
			>
				<label htmlFor="problem" className="mb-3 block text-lg font-semibold">Problem</label>
				<textarea
					id="problem"
					autoFocus
					rows={6}
					maxLength={20_000}
					value={draft}
					onChange={(e) => setDraft(e.target.value)}
					placeholder="Describe the problem, with an example or two."
					className="w-full resize-y rounded-2xl border border-input bg-background p-4 text-sm leading-relaxed"
				/>
				<div className="mt-3 flex gap-2">
					<Button type="submit">Save</Button>
					<Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
				</div>
			</form>
		);
	}

	if (!problem) {
		return (
			<button
				type="button"
				onClick={() => setDraft("")}
				className="panel flex items-center justify-between px-5 py-4 text-left transition-colors hover:bg-white/60"
			>
				Add a problem to work on
				<Plus className="h-5 w-5" aria-hidden />
			</button>
		);
	}

	return (
		<section className="panel px-5 py-4">
			<div className="flex items-center justify-between gap-2">
				<h2 className="text-lg font-semibold tracking-[-0.04em]">Problem</h2>
				<div className="flex gap-1">
					{isHost && (
						<Button size="sm" variant="ghost" onClick={() => setDraft(problem)}>Edit</Button>
					)}
					<Button
						size="sm"
						variant="ghost"
						aria-expanded={isOpen}
						onClick={() => setOpen(!isOpen)}
					>
						{isOpen ? "Hide" : "Show"}
					</Button>
				</div>
			</div>
			{isOpen && (
				<p className="mt-2 max-h-[28vh] overflow-auto whitespace-pre-wrap break-words text-sm leading-relaxed">
					{problem}
				</p>
			)}
		</section>
	);
}
