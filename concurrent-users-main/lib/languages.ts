/** Monaco's language ids, which the backend uses too. */
export const LANGUAGES = [
	{ id: "javascript", label: "JavaScript", file: "main.js" },
	{ id: "python", label: "Python", file: "main.py" },
	{ id: "c", label: "C", file: "main.c" },
	{ id: "rust", label: "Rust", file: "main.rs" },
	{ id: "java", label: "Java", file: "Main.java" },
];

export type Language = (typeof LANGUAGES)[number];

export function findLanguage(id: unknown): Language {
	return LANGUAGES.find((lang) => lang.id === id) ?? LANGUAGES[0];
}

/** What to call the code when it's downloaded. */
export function fileName(language: Language, code: string) {
	// Java only compiles a public class from a file with the same name.
	const publicClass = language.id === "java" && /^\s*public\s+(?:final\s+)?class\s+(\w+)/m.exec(code)?.[1];
	return publicClass ? `${publicClass}.java` : language.file;
}
