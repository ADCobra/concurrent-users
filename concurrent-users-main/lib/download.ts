/** Saves text as a file on this computer. */
export function downloadText(name: string, text: string) {
	const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
	const link = document.createElement("a");
	link.href = url;
	link.download = name;
	link.click();
	// Some browsers read the file only after this function has finished.
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
