import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";

// Use the bundled editor, so that y-monaco and the editor share one copy of Monaco.
window.MonacoEnvironment = {
	getWorker(_id, label) {
		if (label === "javascript" || label === "typescript") {
			return new Worker(
				new URL(
					"monaco-editor/esm/vs/language/typescript/ts.worker.js",
					import.meta.url,
				),
				{ type: "module" },
			);
		}
		return new Worker(
			new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url),
			{ type: "module" },
		);
	},
};
loader.config({ monaco });

export type EditorTheme = "dark" | "light";

/** Colours for the kinds of words in code. */
const syntax = (colors: Record<string, string>) =>
	Object.entries(colors).map(([token, foreground]) => ({ token, foreground }));

monaco.editor.defineTheme("dark", {
	base: "vs-dark",
	inherit: true,
	rules: syntax({
		"": "f1efdc",
		comment: "98947f",
		keyword: "cfb4f9",
		string: "ffb38f",
		number: "a3ddb0",
		type: "a9c6ff",
		annotation: "a9c6ff",
	}),
	colors: {
		"editor.background": "#1c1b17",
		"editor.foreground": "#f1efdc",
		"editor.lineHighlightBorder": "#2b2a24",
		"editorLineNumber.foreground": "#8a8774",
		"editorLineNumber.activeForeground": "#f1efdc",
	},
});
monaco.editor.defineTheme("light", {
	base: "vs",
	inherit: true,
	rules: syntax({
		"": "1c1b17",
		comment: "6f6b57",
		keyword: "6d3cc0",
		string: "a43f14",
		number: "1e6b45",
		type: "1f5bb5",
		annotation: "1f5bb5",
	}),
	colors: {
		"editor.background": "#fffef5",
		"editor.foreground": "#1c1b17",
		"editor.lineHighlightBorder": "#f0eedb",
		"editorLineNumber.foreground": "#747059",
		"editorLineNumber.activeForeground": "#1c1b17",
		"editorUnnecessaryCode.opacity": "#000000aa",
	},
});

export const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
	fontSize: 14,
	lineHeight: 22,
	minimap: { enabled: false },
	padding: { top: 16, bottom: 16 },
	scrollBeyondLastLine: false,
	renderFinalNewline: "on",
	automaticLayout: true,
};

export { monaco };
