"use client";
import MonacoEditor from "@monaco-editor/react";
import { EDITOR_THEME, useStored } from "@/lib/browser-storage";
import { EDITOR_OPTIONS } from "@/lib/monaco";

export default function CodeViewer({ code, lang }: { code: string; lang: string }) {
	const theme = useStored(EDITOR_THEME) === "light" ? "light" : "dark";
	return (
		<MonacoEditor
			language={lang}
			theme={theme}
			value={code}
			options={{ ...EDITOR_OPTIONS, readOnly: true, domReadOnly: true }}
		/>
	);
}
