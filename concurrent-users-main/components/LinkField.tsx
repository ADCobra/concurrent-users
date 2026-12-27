"use client";
import { useId, useState } from "react";
import { Copy, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCopy } from "@/lib/use-copy";

/** A link to copy, with what it's for. */
export default function LinkField({
	label,
	hint,
	link,
	isPrivate = false,
	children,
}: {
	label: string;
	hint: string;
	link: string;
	/** Keeps the secret part off the screen, in case someone is looking. */
	isPrivate?: boolean;
	children?: React.ReactNode;
}) {
	const id = useId();
	const { copy, label: copyLabel, result } = useCopy("Copy");
	const [isShown, setShown] = useState(!isPrivate);
	// If copying is blocked, the link has to be on the screen to be of any use.
	if (result === "failed" && !isShown) setShown(true);

	return (
		<div className="panel p-5">
			<label htmlFor={id} className="flex items-center gap-2 text-lg font-semibold">
				{isPrivate && <Lock className="h-4 w-4" aria-hidden />}
				{label}
			</label>
			<p id={`${id}-hint`} className="mt-1 leading-snug text-muted-foreground">{hint}</p>
			<div className="mt-4 flex gap-2">
				<Input
					id={id}
					readOnly
					aria-describedby={`${id}-hint`}
					value={isShown ? link : link.replace(/#.*/, "#••••••••")}
					onFocus={(e) => e.target.select()}
					className="h-11 min-w-0 px-3 text-sm"
				/>
				<Button
					variant={isPrivate ? "secondary" : "default"}
					className="h-11"
					aria-label={`Copy ${label.toLowerCase()}`}
					onClick={() => copy(link)}
				>
					<Copy className="h-4 w-4" aria-hidden />
					<span role="status">{copyLabel}</span>
				</Button>
			</div>
			{children}
		</div>
	);
}
