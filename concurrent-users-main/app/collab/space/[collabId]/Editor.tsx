"use client";
import { useEffect, useState } from "react";
import MonacoEditor from "@monaco-editor/react";
import { MonacoBinding } from "y-monaco";
import * as Y from "yjs";
import { getCode, type CollabSession } from "@/lib/collab-session";
import { EDITOR_OPTIONS, monaco, THEME } from "@/lib/monaco";

export default function CodeEditor({
	session,
	lang,
	readOnly,
}: {
	session: CollabSession;
	lang: string;
	readOnly: boolean;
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
			theme={THEME}
			options={{
				...EDITOR_OPTIONS,
				readOnly,
				readOnlyMessage: { value: "The host has made you view-only." },
			}}
			onMount={(mounted) => setEditor(mounted)}
		/>
	);
}
