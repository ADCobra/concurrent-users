export type Language = {
	/** Monaco's language id, also shown in the menu. */
	name: string;
	/** The id and file extension the backend's /execute endpoint expects. */
	val: string;
	version: string;
};

export const LANGUAGES: Language[] = [
	{ name: "javascript", val: "js", version: "18.15.0" },
	{ name: "python", val: "py", version: "3.10.0" },
	{ name: "c", val: "c", version: "10.2.0" },
	{ name: "rust", val: "rs", version: "1.68.2" },
	{ name: "java", val: "java", version: "15.0.2" },
];

export function findLanguage(name: unknown): Language {
	return LANGUAGES.find((lang) => lang.name === name) ?? LANGUAGES[0];
}
