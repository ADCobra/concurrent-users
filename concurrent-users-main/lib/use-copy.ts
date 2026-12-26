import { useState } from "react";

/** Copies text, and says on the button whether it worked. */
export function useCopy(idleLabel: string) {
	const [label, setLabel] = useState(idleLabel);
	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			setLabel("Copied");
		} catch {
			setLabel("Couldn't copy");
		}
		setTimeout(() => setLabel(idleLabel), 2_000);
	}
	return { copy, label };
}
