const COLORS = [
	"#f97316",
	"#22c55e",
	"#3b82f6",
	"#ec4899",
	"#eab308",
	"#14b8a6",
	"#a855f7",
	"#ef4444",
];

export function memberColor(id: number) {
	return COLORS[id % COLORS.length];
}

/** Escapes text for a quoted CSS string. Names come from other people. */
export function cssString(text: string) {
	const escaped = Array.from(text, (char) =>
		/[a-zA-Z0-9]/.test(char) ? char : `\\${char.codePointAt(0)!.toString(16)} `,
	).join("");
	return `"${escaped}"`;
}

/** Colours and name labels for the cursors that y-monaco draws. */
export function cursorStyles(members: { id: number; name: string }[]) {
	return members
		.map(({ id, name }) => {
			const color = memberColor(id);
			return [
				`.yRemoteSelection-${id} { background-color: ${color}55; }`,
				`.yRemoteSelectionHead-${id} { border-color: ${color}; }`,
				`.yRemoteSelectionHead-${id}::after { background-color: ${color}; content: ${cssString(name)}; }`,
			].join("\n");
		})
		.join("\n");
}
