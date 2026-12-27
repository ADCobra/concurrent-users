import type { Member } from "./collab-session";

const COLORS = [
	"#ff9b71",
	"#7bd88f",
	"#8ab4ff",
	"#ff8fc7",
	"#ffd866",
	"#6fdccb",
	"#c4a1ff",
	"#ff8a8a",
];

/** A colour for each person. They're all different until there are more people than colours. */
export function memberColors(members: Pick<Member, "id">[]) {
	const colors = new Map<string, string>();
	for (const { id } of members) {
		let choice = 0;
		for (const char of id) choice = (choice * 31 + char.charCodeAt(0)) >>> 0;
		const taken = new Set(colors.values());
		if (taken.size < COLORS.length) {
			while (taken.has(COLORS[choice % COLORS.length])) choice++;
		}
		colors.set(id, COLORS[choice % COLORS.length]);
	}
	return colors;
}

/** Escapes text for a quoted CSS string. Names come from other people. */
export function cssString(text: string) {
	const escaped = Array.from(text, (char) =>
		/[a-zA-Z0-9]/.test(char) ? char : `\\${char.codePointAt(0)!.toString(16)} `,
	).join("");
	return `"${escaped}"`;
}

/** Colours and name labels for the cursors that y-monaco draws, one per open tab. */
export function cursorStyles(members: Member[]) {
	const colors = memberColors(members);
	return members
		.flatMap(({ id, name, clientIds }) => {
			const color = colors.get(id);
			return clientIds.map((clientId) =>
				[
					`.yRemoteSelection-${clientId} { background-color: ${color}55; }`,
					`.yRemoteSelectionHead-${clientId} { border-color: ${color}; }`,
					`.yRemoteSelectionHead-${clientId}::after { background-color: ${color}; content: ${cssString(name)}; }`,
				].join("\n"),
			);
		})
		.join("\n");
}
