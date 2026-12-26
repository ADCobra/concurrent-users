"use client";
import MonacoEditor from "@monaco-editor/react";
import { EDITOR_OPTIONS, THEME } from "@/lib/monaco";

export default function CodeViewer({ code, lang }: { code: string; lang: string }) {
	return (
		<MonacoEditor
			language={lang}
			theme={THEME}
			value={code}
			options={{ ...EDITOR_OPTIONS, readOnly: true, domReadOnly: true }}
		/>
	);
}
