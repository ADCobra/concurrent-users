"use client";
import { Button } from "@/components/ui/button";
import type { Growth } from "@/lib/collab-session";
import { findLanguage } from "@/lib/languages";

/** How the code's time and memory grow with its input, for hosts. */
export default function Speed({
	growth,
	canMeasure,
	isBusy,
	onMeasure,
}: {
	growth: Growth | null;
	/** Only the library's problems come with large inputs. */
	canMeasure: boolean;
	/** The code is running, for this or for something else. */
	isBusy: boolean;
	onMeasure: () => void;
}) {
	const isMeasuring = Boolean(growth?.running);
	return (
		<div className="grid gap-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<p className="max-w-xl text-muted-foreground">
					{canMeasure
						? "Runs the code with larger and larger inputs, to see how it slows down. This takes up to a minute, and doesn't check the answers."
						: "This works for problems from the library, because they come with large inputs."}
				</p>
				{canMeasure && (
					<Button size="sm" variant="secondary" disabled={isBusy} onClick={onMeasure}>
						{isMeasuring ? "Measuring..." : growth ? "Measure again" : "Measure the speed"}
					</Button>
				)}
			</div>
			{growth?.error && (
				<pre className="code max-h-48 overflow-auto rounded-xl bg-[#ffe6e1] p-3 text-destructive">{growth.error}</pre>
			)}
			{growth && (growth.summary || growth.points.length > 0) && (
				<div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
					<p role="status" className="font-medium">{growth.summary}</p>
					{growth.points.length > 0 && <Points growth={growth} />}
				</div>
			)}
		</div>
	);
}

function Points({ growth }: { growth: Growth }) {
	return (
		<table className="w-full text-sm tabular-nums">
			<caption className="pb-2 text-left text-muted-foreground">
				The {findLanguage(growth.language).label} code, measured by {growth.by}
			</caption>
			<thead>
				<tr className="border-b-2 text-left">
					<th className="py-1 font-semibold">Input size</th>
					<th className="py-1 text-right font-semibold">Time</th>
					<th className="py-1 text-right font-semibold">Memory</th>
				</tr>
			</thead>
			<tbody>
				{growth.points.map(({ size, seconds, memoryKb }) => (
					<tr key={size} className="border-b">
						<td className="py-1">{size.toLocaleString("en-US")}</td>
						<td className="py-1 text-right">{seconds.toFixed(2)} s</td>
						<td className="py-1 text-right">
							{memoryKb ? `${Math.max(1, Math.round(memoryKb / 1024))} MB` : <span title="It finished too fast to measure">-</span>}
						</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}
