/** What is in the documents that people edit together. */
import type * as Y from "yjs";
import { findLanguage } from "./languages";

export const getCode = (doc: Y.Doc) => doc.getText("code");
export const getInput = (doc: Y.Doc) => doc.getText("input");
export const getSettings = (doc: Y.Doc) => doc.getMap<unknown>("settings");
export const getNotes = (hostDoc: Y.Doc) => hostDoc.getText("notes");
export const getScorecard = (hostDoc: Y.Doc) => hostDoc.getMap<unknown>("scorecard");
/** The last answer of each kind. See assistant.ts. */
export const getAnswers = (hostDoc: Y.Doc) => hostDoc.getMap<unknown>("assistant");

/** Changes the language, and the starter code with it if nobody has edited that yet. */
export function switchLanguage(
	doc: Y.Doc,
	id: string,
	starters: Record<string, string> | null,
) {
	const settings = getSettings(doc);
	const code = getCode(doc);
	doc.transact(() => {
		const starter = starters?.[findLanguage(settings.get("language")).id];
		const isUntouched = !code.toString().trim() || code.toString() === starter;
		if (starters?.[id] && isUntouched) {
			code.delete(0, code.length);
			code.insert(0, starters[id]);
		}
		settings.set("language", id);
	});
}
