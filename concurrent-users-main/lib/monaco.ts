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

export const THEME = "conc-users";
monaco.editor.defineTheme(THEME, {
	base: "vs-dark",
	inherit: true,
	rules: [],
	colors: {
		"editor.background": "#0a0a0a",
		"editor.lineHighlightBorder": "#1c1c1c",
		"editorLineNumber.foreground": "#5a5a5a",
	},
});

export const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
	fontSize: 14,
	lineHeight: 22,
	minimap: { enabled: false },
	padding: { top: 20, bottom: 20 },
	scrollBeyondLastLine: false,
	automaticLayout: true,
};

export { monaco };
