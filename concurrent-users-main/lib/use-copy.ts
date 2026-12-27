import { useState } from "react";

const TEXT = { copied: "Copied", failed: "Couldn't copy" };

/** Copies text, and says on the button whether it worked. */
export function useCopy(idleLabel: string) {
	const [result, setResult] = useState<keyof typeof TEXT | null>(null);
	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			setResult("copied");
		} catch {
			setResult("failed");
		}
		setTimeout(() => setResult(null), 2_000);
	}
	return { copy, label: result ? TEXT[result] : idleLabel, result };
}
