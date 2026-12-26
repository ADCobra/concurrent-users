/** Monaco's language ids, which the backend uses too. */
export const LANGUAGES = [
	{ id: "javascript", label: "JavaScript" },
	{ id: "python", label: "Python" },
	{ id: "c", label: "C" },
	{ id: "rust", label: "Rust" },
	{ id: "java", label: "Java" },
];

export function findLanguage(id: unknown) {
	return LANGUAGES.find((lang) => lang.id === id) ?? LANGUAGES[0];
}
