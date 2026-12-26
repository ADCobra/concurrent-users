"use client";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	getInput,
	getSettings,
	type CollabSession,
	type Run,
} from "@/lib/collab-session";
import { findLanguage, LANGUAGES } from "@/lib/languages";
import { useSharedText } from "@/lib/shared-text";
import { cn } from "@/lib/utils";

export default function RunPanel({
	session,
	language,
	run,
	canEdit,
	canRunCode,
	onRun,
}: {
	session: CollabSession;
	language: { id: string; label: string };
	run: Run | null;
	canEdit: boolean;
	canRunCode: boolean;
	onRun: () => void;
}) {
	const [input, setInput] = useSharedText(getInput(session.doc));

	return (
		<section className="panel flex flex-col gap-3 p-5">
			<div className="flex gap-2">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="secondary" disabled={!canEdit} className="flex-1 justify-between">
							<span className="sr-only">Language: </span>
							{language.label}
							<ChevronDown className="h-4 w-4" aria-hidden />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-52">
						<DropdownMenuRadioGroup
							value={language.id}
							onValueChange={(id) => getSettings(session.doc).set("language", id)}
						>
							{LANGUAGES.map(({ id, label }) => (
								<DropdownMenuRadioItem key={id} value={id}>{label}</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
				<Button
					className="w-28"
					disabled={!canEdit || !canRunCode || run?.running}
					onClick={onRun}
				>
					{run?.running ? "Running..." : "Run"}
				</Button>
			</div>

			<div>
				<label htmlFor="input" className="mb-1.5 block text-sm text-muted-foreground">Input</label>
				<textarea
					id="input"
					rows={2}
					readOnly={!canEdit}
					spellCheck={false}
					value={input}
					onChange={(e) => setInput(e.target.value)}
					placeholder="What the program reads, if anything"
					className="block w-full resize-y rounded-2xl border border-input bg-background px-4 py-3 font-mono text-[13px] tracking-normal"
				/>
			</div>

			<div>
				<h2 className="mb-1.5 text-sm text-muted-foreground">
					Output
					{run && !run.running && ` from ${run.by}'s ${findLanguage(run.language).label} run`}
				</h2>
				<pre
					aria-live="polite"
					className={cn(
						"h-40 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-[#0a0a0a] px-4 py-3 font-mono text-[13px] tracking-normal",
						run?.ok === false && !run.running ? "text-[#ff8a8a]" : "text-white/90",
					)}
				>
					{!canRunCode
						? "Running code is turned off on this server."
						: run?.running
							? `${run.by} is running the code...`
							: (run?.output ?? "Press Run to see the output here.")}
				</pre>
			</div>
		</section>
	);
}
