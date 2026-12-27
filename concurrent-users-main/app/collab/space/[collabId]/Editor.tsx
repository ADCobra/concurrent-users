"use client";
import { useEffect, useState } from "react";
import MonacoEditor from "@monaco-editor/react";
import { ChevronDown, Download, Moon, Play, Sparkles, Sun } from "lucide-react";
import { MonacoBinding } from "y-monaco";
import * as Y from "yjs";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EDITOR_THEME, useStored, writeStored } from "@/lib/browser-storage";
import type { CollabSession } from "@/lib/collab-session";
import { downloadText } from "@/lib/download";
import { fileName, LANGUAGES, type Language } from "@/lib/languages";
import { EDITOR_OPTIONS, monaco, type EditorTheme } from "@/lib/monaco";
import { getCode, switchLanguage } from "@/lib/space-doc";
import { cn } from "@/lib/utils";

type Editor = monaco.editor.IStandaloneCodeEditor;

/** Connects the editor to the code that everyone shares. */
function useSharedCode(editor: Editor | null, session: CollabSession) {
	useEffect(() => {
		const model = editor?.getModel();
		if (!editor || !model) return;

		// Everyone must count line endings the same way, whatever their system uses.
		model.setEOL(monaco.editor.EndOfLineSequence.LF);
		const code = getCode(session.doc);
		const binding = new MonacoBinding(code, model, new Set([editor]), session.awareness);

		// Monaco's own undo would also take back other people's edits.
		const undoManager = new Y.UndoManager(code, { trackedOrigins: new Set([binding]) });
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
}

/** Lets the editor's "Format Document" command use our formatters. */
function useFormatting(onProblem: (message: string) => void) {
	useEffect(() => {
		const provider = monaco.languages.registerDocumentFormattingEditProvider(
			LANGUAGES.map(({ id }) => id),
			{
				async provideDocumentFormattingEdits(model) {
					try {
						// Loaded only when someone needs it, because formatters are large.
						const { formatCode } = await import("@/lib/format");
						const text = await formatCode(model.getLanguageId(), model.getValue());
						// The editor works out which parts changed, so everyone's cursors stay put.
						return [{ range: model.getFullModelRange(), text }];
					} catch (e) {
						onProblem((e as Error).message);
						return [];
					}
				},
			},
		);
		return () => provider.dispose();
	}, [onProblem]);
}

export default function Editor({
	session,
	language,
	starters,
	canEdit,
	canRun,
	isRunning,
	onRun,
	onProblem,
}: {
	session: CollabSession;
	language: Language;
	starters: Record<string, string> | null;
	canEdit: boolean;
	canRun: boolean;
	isRunning: boolean;
	onRun: () => void;
	/** Has to be the same function every time. */
	onProblem: (message: string) => void;
}) {
	const [editor, setEditor] = useState<Editor | null>(null);
	const [isFormatting, setFormatting] = useState(false);
	const theme: EditorTheme = useStored(EDITOR_THEME) === "light" ? "light" : "dark";
	useSharedCode(editor, session);
	useFormatting(onProblem);

	async function handleFormat() {
		setFormatting(true);
		await editor?.getAction("editor.action.formatDocument")?.run();
		setFormatting(false);
	}

	function handleDownload() {
		const code = getCode(session.doc).toString();
		downloadText(fileName(language, code), code);
	}

	return (
		<div className="flex h-full flex-col">
			<div role="toolbar" aria-label="Code" className="flex flex-wrap items-center gap-1 border-b-2 bg-card p-2">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="secondary" size="sm" disabled={!canEdit} className="h-9 text-sm">
							<span className="sr-only">Language: </span>
							{language.label}
							<ChevronDown className="h-4 w-4" aria-hidden />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-44" align="start">
						<DropdownMenuRadioGroup
							value={language.id}
							onValueChange={(id) => switchLanguage(session.doc, id, starters)}
						>
							{LANGUAGES.map(({ id, label }) => (
								<DropdownMenuRadioItem key={id} value={id}>{label}</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>
				<Button
					variant="ghost"
					size="sm"
					className="h-9"
					disabled={!canEdit || !editor || isFormatting}
					onClick={handleFormat}
				>
					<Sparkles className="h-4 w-4" aria-hidden />
					<span className="sr-only sm:not-sr-only">{isFormatting ? "Formatting..." : "Format"}</span>
				</Button>
				<Button
					variant="ghost"
					size="icon"
					className="ml-auto h-9 w-9"
					aria-label={theme === "dark" ? "Use the light editor" : "Use the dark editor"}
					title={theme === "dark" ? "Use the light editor" : "Use the dark editor"}
					onClick={() => writeStored(EDITOR_THEME, theme === "dark" ? "light" : "dark")}
				>
					{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
				</Button>
				<Button
					variant="ghost"
					size="icon"
					className="mr-1 h-9 w-9"
					aria-label="Download the code"
					title="Download the code"
					onClick={handleDownload}
				>
					<Download className="h-4 w-4" />
				</Button>
				<Button className="h-9 w-24 px-2 sm:w-28" disabled={!canEdit || !canRun || isRunning} onClick={onRun}>
					<Play className="hidden h-3.5 w-3.5 fill-current sm:block" aria-hidden />
					{isRunning ? "Running..." : "Run"}
				</Button>
			</div>
			<div className={cn("min-h-0 flex-1", theme === "dark" ? "bg-ink" : "bg-sheet")}>
				<MonacoEditor
					language={language.id}
					theme={theme}
					options={{
						...EDITOR_OPTIONS,
						readOnly: !canEdit,
						readOnlyMessage: { value: "The host has made you view-only." },
					}}
					onMount={(mounted) => setEditor(mounted)}
				/>
			</div>
		</div>
	);
}
