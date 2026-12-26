"use client";
import { useEffect, useState } from "react";
import MonacoEditor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import { MonacoBinding } from "y-monaco";
import * as Y from "yjs";
import type { CollabSession } from "@/lib/collab-session";
import { getCode } from "@/lib/collab-sync";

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

export default function CodeEditor({
	session,
	lang,
}: {
	session: CollabSession;
	lang: string;
}) {
	const [editor, setEditor] =
		useState<monaco.editor.IStandaloneCodeEditor | null>(null);

	useEffect(() => {
		const model = editor?.getModel();
		if (!editor || !model) return;

		// Everyone must count line endings the same way, whatever their system uses.
		model.setEOL(monaco.editor.EndOfLineSequence.LF);
		const code = getCode(session.doc);
		const binding = new MonacoBinding(
			code,
			model,
			new Set([editor]),
			session.awareness,
		);

		// Monaco's own undo would also take back other people's edits.
		const undoManager = new Y.UndoManager(code, {
			trackedOrigins: new Set([binding]),
		});
		const { CtrlCmd, Shift } = monaco.KeyMod;
		const { KeyY, KeyZ } = monaco.KeyCode;
		const actions = [
			editor.addAction({
				id: "collab-undo",
				label: "Undo",
				keybindings: [CtrlCmd | KeyZ],
				run: () => void undoManager.undo(),
			}),
			editor.addAction({
				id: "collab-redo",
				label: "Redo",
				keybindings: [CtrlCmd | Shift | KeyZ, CtrlCmd | KeyY],
				run: () => void undoManager.redo(),
			}),
		];

		return () => {
			actions.forEach((action) => action.dispose());
			undoManager.destroy();
			binding.destroy();
		};
	}, [editor, session]);

	return (
		<MonacoEditor
			language={lang}
			theme="vs-dark"
			onMount={(mounted) => setEditor(mounted)}
		/>
	);
}
