"use client";
import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A window over the page. Show it by rendering it, and stop rendering it on onClose. */
export default function Dialog({
	title,
	onClose,
	canClose,
	className,
	children,
}: {
	title: string;
	onClose: () => void;
	/** Asked before closing, so that unsaved work isn't lost. */
	canClose?: () => boolean;
	className?: string;
	children: React.ReactNode;
}) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();

	useEffect(() => {
		const dialog = dialogRef.current;
		dialog?.showModal();
		return () => dialog?.close();
	}, []);

	const tryToClose = () => {
		if (!canClose || canClose()) onClose();
	};

	return (
		<dialog
			ref={dialogRef}
			aria-labelledby={titleId}
			onCancel={(e) => {
				e.preventDefault();
				tryToClose();
			}}
			onClose={() => {
				// Some browsers close it when Escape is pressed twice, whatever onCancel says.
				if (!dialogRef.current?.open) onClose();
			}}
			className={cn(
				"m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-ink bg-background p-0 text-foreground backdrop:bg-ink/45 open:flex",
				className,
			)}
		>
			<header className="flex items-center justify-between gap-4 px-6 pb-3 pt-5">
				<h2 id={titleId} className="heading text-3xl">{title}</h2>
				<Button size="icon" variant="ghost" aria-label="Close" onClick={tryToClose}>
					<X className="h-5 w-5" aria-hidden />
				</Button>
			</header>
			{children}
		</dialog>
	);
}
