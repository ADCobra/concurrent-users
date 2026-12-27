"use client";
import { cn } from "@/lib/utils";

type Tab<Id extends string> = { id: Id; label: React.ReactNode };

/** The buttons that switch between tabs. Put `panelProps` on the element they control. */
export function Tabs<Id extends string>({
	name,
	label,
	tabs,
	current,
	onChange,
}: {
	/** Used in the elements' ids, so it has to be different for each set of tabs. */
	name: string;
	label: string;
	tabs: Tab<Id>[];
	current: Id;
	onChange: (id: Id) => void;
}) {
	function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
		const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
		if (!step) return;
		const index = tabs.findIndex(({ id }) => id === current);
		const next = (index + step + tabs.length) % tabs.length;
		onChange(tabs[next].id);
		(e.currentTarget.children[next] as HTMLElement).focus();
	}

	return (
		<div role="tablist" aria-label={label} className="flex gap-1" onKeyDown={handleKeyDown}>
			{tabs.map(({ id, label: text }) => (
				<button
					key={id}
					type="button"
					role="tab"
					id={`${name}-tab-${id}`}
					aria-selected={id === current}
					aria-controls={`${name}-panel`}
					tabIndex={id === current ? 0 : -1}
					onClick={() => onChange(id)}
					className={cn(
						"flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
						id === current ? "bg-ink text-paper" : "text-muted-foreground hover:bg-accent hover:text-ink",
					)}
				>
					{text}
				</button>
			))}
		</div>
	);
}

export const panelProps = (name: string, current: string) => ({
	role: "tabpanel",
	id: `${name}-panel`,
	"aria-labelledby": `${name}-tab-${current}`,
});
