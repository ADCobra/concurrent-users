"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CollabSession } from "@/lib/collab-session";
import { AREAS, SCORES, VERDICT, VERDICTS } from "@/lib/scorecard";
import { useSharedMap } from "@/lib/shared-map";
import { useSharedText } from "@/lib/shared-text";
import { getNotes, getScorecard } from "@/lib/space-doc";
import { cn } from "@/lib/utils";

/** What the hosts think of the interview. Nobody else gets any of this. */
export default function Notes({
	session,
	onDownload,
}: {
	session: CollabSession;
	onDownload: () => Promise<void>;
}) {
	const scorecard = getScorecard(session.hostDoc);
	const scores = useSharedMap(scorecard);
	const [notes, setNotes] = useSharedText(getNotes(session.hostDoc));
	const [isDownloading, setDownloading] = useState(false);

	// Choosing the same score again takes it back.
	const score = (id: string, value: number) =>
		scores[id] === value ? scorecard.delete(id) : scorecard.set(id, value);

	return (
		<div className="flex h-full flex-col">
			<div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto px-5 pb-4">
				<textarea
					aria-label="Notes"
					value={notes}
					onChange={(e) => setNotes(e.target.value)}
					placeholder="What stands out? Only hosts can see this."
					className="field min-h-32 w-full flex-1 resize-none p-3 text-[15px] leading-relaxed"
				/>
				<div className="grid gap-1.5">
					{AREAS.map(({ id, label }) => (
						<div key={id} role="group" aria-label={label} className="flex items-center justify-between gap-3">
							<span className="text-[15px] font-medium leading-tight">{label}</span>
							<div className="flex gap-1">
								{SCORES.map((name, i) => (
									<Option
										key={name}
										label={`${i + 1}: ${name}`}
										isChosen={scores[id] === i + 1}
										onClick={() => score(id, i + 1)}
										className="w-9"
									>
										{i + 1}
									</Option>
								))}
							</div>
						</div>
					))}
				</div>
				<div role="group" aria-label="Recommendation" className="grid grid-cols-4 gap-1 border-t-2 pt-4">
					{VERDICTS.map((name, i) => (
						<Option
							key={name}
							label={name}
							isChosen={scores[VERDICT] === i + 1}
							onClick={() => score(VERDICT, i + 1)}
						>
							{name}
						</Option>
					))}
				</div>
			</div>
			<div className="border-t-2 p-3">
				<Button
					variant="secondary"
					className="w-full"
					disabled={isDownloading}
					onClick={async () => {
						setDownloading(true);
						await onDownload();
						setDownloading(false);
					}}
				>
					<Download className="h-4 w-4" aria-hidden />
					Download with the final code
				</Button>
			</div>
		</div>
	);
}

function Option({
	label,
	isChosen,
	onClick,
	className,
	children,
}: {
	label: string;
	isChosen: boolean;
	onClick: () => void;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			aria-pressed={isChosen}
			onClick={onClick}
			className={cn(
				"h-8 rounded-lg border-2 text-sm font-semibold transition-colors hover:border-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
				isChosen ? "border-ink bg-primary" : "bg-card",
				className,
			)}
		>
			{children}
		</button>
	);
}
