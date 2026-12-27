"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import type { TestCase } from "@/lib/collab-session";

const MAX_TESTS = 20;
const MAX_LENGTH = 10_000;

type Draft = { key: string; id?: string; input: string; expected: string; hidden: boolean };

let keys = 0;
const newTest = (): Draft => ({ key: `new-${++keys}`, input: "", expected: "", hidden: false });

/** Where hosts write the tests. */
export default function TestsDialog({
	tests,
	onSave,
	onClose,
}: {
	tests: TestCase[];
	/** Resolves to an error code, or null if it worked. */
	onSave: (tests: Omit<Draft, "key">[]) => Promise<string | null>;
	onClose: () => void;
}) {
	const [drafts, setDrafts] = useState<Draft[]>(() =>
		tests.length
			? tests.map(({ id, input = "", expected = "", hidden }) => ({ key: id, id, input, expected, hidden }))
			: [newTest()],
	);
	const [isChanged, setChanged] = useState(false);
	const [error, setError] = useState("");

	function edit(next: Draft[]) {
		setDrafts(next);
		setChanged(true);
	}
	const change = (key: string, changes: Partial<Draft>) =>
		edit(drafts.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)));

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError("");
		const filled = drafts.filter(({ input, expected }) => input.trim() || expected.trim());
		const code = await onSave(filled.map(({ id, input, expected, hidden }) => ({ id, input, expected, hidden })));
		if (code) setError(code === "invalid" ? "That's too much text for the tests." : "That didn't work. Please try again.");
		else onClose();
	}

	return (
		<Dialog
			title="Tests"
			className="max-w-3xl"
			onClose={onClose}
			canClose={() => !isChanged || window.confirm("Close without saving the tests?")}
		>
			<form onSubmit={handleSubmit} className="flex min-h-0 flex-col">
				<p className="px-6 pb-4 text-muted-foreground">
					Each test gives the program its input and compares what it prints. Extra spaces at the end of a
					line don&apos;t matter. People can&apos;t see what is in a hidden test, only whether it passed.
				</p>
				<ol className="grid min-h-0 gap-3 overflow-auto border-t-2 bg-card p-4 md:p-6">
					{drafts.map(({ key, input, expected, hidden }, i) => (
						<li key={key} className="rounded-xl border-2 bg-background p-4">
							<div className="flex items-center gap-4">
								<h3 className="mr-auto font-semibold">Test {i + 1}</h3>
								<label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
									<input
										type="checkbox"
										checked={hidden}
										onChange={(e) => change(key, { hidden: e.target.checked })}
										className="h-4 w-4 accent-ink"
									/>
									Hidden
								</label>
								<Button
									type="button"
									size="icon-sm"
									variant="ghost"
									aria-label={`Delete test ${i + 1}`}
									onClick={() => edit(drafts.filter((draft) => draft.key !== key))}
								>
									<Trash2 className="h-4 w-4" />
								</Button>
							</div>
							<div className="mt-2 grid gap-3 sm:grid-cols-2">
								{([["input", "Input", input], ["expected", "Expected output", expected]] as const).map(
									([field, label, value]) => (
										<label key={field} className="block text-sm text-muted-foreground">
											{label}
											<textarea
												rows={3}
												spellCheck={false}
												maxLength={MAX_LENGTH}
												value={value}
												onChange={(e) => change(key, { [field]: e.target.value })}
												className="field code mt-1 block w-full resize-y p-3 text-ink"
											/>
										</label>
									),
								)}
							</div>
						</li>
					))}
					{drafts.length < MAX_TESTS && (
						<li>
							<Button type="button" variant="secondary" onClick={() => edit([...drafts, newTest()])}>
								<Plus className="h-4 w-4" aria-hidden />
								Add a test
							</Button>
						</li>
					)}
				</ol>
				<div className="flex items-center gap-4 border-t-2 px-6 py-4">
					<Button type="submit">Save tests</Button>
					<p role="alert" className="text-sm text-destructive">{error}</p>
				</div>
			</form>
		</Dialog>
	);
}
