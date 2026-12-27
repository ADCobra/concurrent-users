/** Small moving pictures of what the app does, for the home page. */
import { Check, Lock, MicOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

const PEACH = "#ff9b71";
const MINT = "#7bd88f";
const SKY = "#8ab4ff";

/** Someone's cursor, right after the text it's in. */
function Cursor({ name, color }: { name: string; color: string }) {
	return (
		<span className="relative">
			<span className="absolute top-[-0.2rem] h-6 w-0.5" style={{ backgroundColor: color }} />
			<span
				className="absolute top-[1.3rem] rounded-md rounded-tl-none px-1.5 font-sans text-xs font-semibold leading-5 text-black"
				style={{ backgroundColor: color }}
			>
				{name}
			</span>
		</span>
	);
}

const Keyword = ({ children }: { children: string }) => (
	<span className="text-[#cfb4f9]">{children}</span>
);

export function CursorsArt() {
	return (
		<div
			className="overflow-hidden whitespace-nowrap rounded-2xl bg-ink px-4 pb-10 pt-6 font-mono text-xs leading-8 text-paper/85 md:px-6 md:text-[15px]"
			aria-hidden
		>
			<p><Keyword>def</Keyword> pair_with_sum<Cursor name="Asha" color={PEACH} />(numbers, target):</p>
			<p className="pl-[4ch]">seen = {"{}"}</p>
			<p className="pl-[4ch]"><Keyword>for</Keyword> i, n <Keyword>in</Keyword> enumerate(numbers):</p>
			<p className="pl-[8ch]"><Keyword>if</Keyword> target - n <Keyword>in</Keyword> seen:</p>
			<p className="pl-[12ch]">
				<Keyword>return</Keyword>{" "}
				<span className="bg-[#7bd88f]/30">seen[target - n]</span>
				<Cursor name="Leo" color={MINT} />, i
			</p>
			<p className="pl-[8ch]">seen[n] = i<Cursor name="Hanna" color={SKY} /></p>
		</div>
	);
}

function Person({ initial, color, children }: { initial: string; color: string; children?: React.ReactNode }) {
	return (
		<span
			className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink font-serif text-4xl"
			style={{ backgroundColor: color }}
		>
			{initial}
			{children}
		</span>
	);
}

export function CallArt() {
	return (
		<div className="flex h-full min-h-48 flex-col items-center justify-center gap-7" aria-hidden>
			<div className="flex -space-x-3">
				<Person initial="H" color={SKY} />
				<Person initial="A" color={PEACH} />
				<Person initial="L" color={MINT}>
					<span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-sheet">
						<MicOff className="h-4 w-4" />
					</span>
				</Person>
			</div>
			<div className="flex h-14 items-center gap-1.5 rounded-full border-2 border-ink bg-sheet px-6">
				{[10, 18, 28, 14, 24, 32, 20, 12, 26, 16, 22, 10].map((height, i) => (
					<span
						key={i}
						className="bounce-bar w-1 rounded-full bg-ink"
						style={{ height, animationDelay: `${i * -0.17}s` }}
					/>
				))}
			</div>
		</div>
	);
}

const TESTS = [
	{ name: "4 9 1 15 6, target 16", passed: true },
	{ name: "8 3 5 11, target 8", passed: true },
	{ name: "Hidden test", passed: true, hidden: true },
	{ name: "Hidden test", passed: false, hidden: true },
];

export function TestsArt() {
	return (
		<ul className="grid gap-2" aria-hidden>
			{TESTS.map(({ name, passed, hidden }, i) => (
				<li
					key={i}
					className="flex items-center gap-3 rounded-xl border-2 border-ink bg-sheet px-4 py-2.5 font-medium text-ink"
				>
					<span
						className={cn(
							"flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
							passed ? "bg-[#7bd88f]" : "bg-[#ff9d9d]",
						)}
					>
						{passed ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}
					</span>
					<span className="truncate">{name}</span>
					{hidden && <Lock className="ml-auto h-4 w-4 shrink-0" />}
				</li>
			))}
		</ul>
	);
}

export function LibraryArt() {
	return (
		<div className="relative h-60" aria-hidden>
			{[
				{ title: "Balanced brackets", level: "Easy", place: "left-0 top-14 -rotate-6 bg-[#cdeed3]" },
				{ title: "Rain between the rooftops", level: "Hard", place: "hidden left-[32%] top-2 rotate-3 bg-[#d5e3ff] md:flex" },
				{ title: "Meeting rooms", level: "Medium", place: "left-[46%] top-6 rotate-3 bg-sheet md:left-[64%] md:top-16 md:-rotate-2" },
			].map(({ title, level, place }) => (
				<div
					key={title}
					className={cn(
						"absolute flex h-40 w-40 flex-col justify-between rounded-2xl border-2 border-ink p-4 text-ink md:w-52",
						place,
					)}
				>
					<span className="w-fit rounded-md border-2 border-ink px-2 text-sm font-semibold">{level}</span>
					<span className="font-serif text-2xl leading-none tracking-[-0.02em] md:text-3xl md:leading-none">{title}</span>
				</div>
			))}
		</div>
	);
}

export function NotesArt() {
	return (
		<div className="rounded-2xl border-2 border-ink bg-sheet p-5 text-ink" aria-hidden>
			{[["Problem solving", 4], ["Code quality", 3], ["Communication", 4]].map(([name, score]) => (
				<div key={name} className="flex items-center justify-between py-1.5 font-medium">
					{name}
					<span className="flex gap-1">
						{[1, 2, 3, 4].map((value) => (
							<span
								key={value}
								className={cn("h-5 w-7 rounded border-2 border-ink", value <= Number(score) && "bg-lilac-dark")}
							/>
						))}
					</span>
				</div>
			))}
			<p className="mt-3 border-t-2 pt-3 font-serif text-xl italic leading-snug">
				Asked what happens with an empty list before writing a line.
			</p>
		</div>
	);
}

export function ReplayArt() {
	return (
		<div className="flex h-full min-h-48 flex-col justify-end" aria-hidden>
			<div className="mb-5 flex h-28 items-end gap-1.5">
				{[3, 5, 9, 6, 2, 1, 4, 8, 10, 7, 5, 3, 1, 2, 6, 9, 8, 4, 6, 3, 5, 7].map((height, i) => (
					<span key={i} className="flex-1 rounded-full bg-paper/25" style={{ height: `${height * 10}%` }} />
				))}
			</div>
			<div className="h-2 rounded-full bg-paper/20">
				<div className="scrub h-full w-1/2 rounded-full bg-[#ff9b71]" />
			</div>
		</div>
	);
}
