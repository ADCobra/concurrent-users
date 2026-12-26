"use client";
import { useState } from "react";
import Link from "next/link";
import RollText from "@/components/site/RollText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { USER_NAME, useStored, writeStored } from "@/lib/browser-storage";
import { cleanUserName, MAX_NAME_LENGTH, MIN_NAME_LENGTH } from "@/lib/user-name";

/** Asks for a name, starting with the one used last time. */
export default function NameForm({
	submitLabel,
	onSubmit,
}: {
	submitLabel: string;
	/** Throws an Error with a message for the person if it fails. */
	onSubmit: (name: string) => Promise<void>;
}) {
	const lastName = useStored(USER_NAME) ?? "";
	const [typed, setTyped] = useState<string | null>(null);
	const [error, setError] = useState("");
	const [isSubmitting, setSubmitting] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		const name = cleanUserName(typed ?? lastName);
		if (!name) {
			setError(`Use at least ${MIN_NAME_LENGTH} characters.`);
			return;
		}
		setError("");
		setSubmitting(true);
		try {
			await onSubmit(name);
			writeStored(USER_NAME, name);
		} catch (e) {
			setError((e as Error).message);
		}
		setSubmitting(false);
	}

	return (
		<form onSubmit={handleSubmit} noValidate>
			<Label htmlFor="name" className="mb-2 block">Your name</Label>
			<Input
				id="name"
				autoFocus
				autoComplete="nickname"
				maxLength={MAX_NAME_LENGTH}
				placeholder="Everyone in the space sees this"
				value={typed ?? lastName}
				onChange={(e) => setTyped(e.target.value)}
				aria-invalid={Boolean(error)}
				aria-describedby="name-error"
			/>
			<p id="name-error" role="alert" className="min-h-8 pt-2 text-sm text-destructive">
				{error}
			</p>
			<div className="grid gap-3">
				<Button size="lg" type="submit" disabled={isSubmitting}>
					<RollText>{submitLabel}</RollText>
				</Button>
				<Button size="lg" variant="ghost" asChild>
					<Link href="/">Cancel</Link>
				</Button>
			</div>
		</form>
	);
}
