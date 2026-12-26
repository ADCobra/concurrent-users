/** Small moving pictures of what the app does, for the home page. */

function Cursor({ name, color, className }: { name: string; color: string; className: string }) {
	return (
		<span className={`drift absolute ${className}`}>
			<span className="block h-5 w-0.5" style={{ backgroundColor: color }} />
			<span
				className="block rounded-lg rounded-tl-none px-1.5 text-[11px] leading-[18px] text-black"
				style={{ backgroundColor: color }}
			>
				{name}
			</span>
		</span>
	);
}

const frame =
	"relative h-44 overflow-hidden rounded-[20px] bg-[#0a0a0a] p-5 font-mono text-[13px] leading-6 tracking-normal text-white/80";

export function CursorsArt() {
	return (
		<div className={frame} aria-hidden>
			<p><span className="text-[#c4a1ff]">def</span> two_sum(nums, target):</p>
			<p className="pl-6">seen = {"{}"}</p>
			<p className="pl-6"><span className="text-[#c4a1ff]">for</span> i, n <span className="text-[#c4a1ff]">in</span> enumerate(nums):</p>
			<p className="pl-12"><span className="text-[#c4a1ff]">if</span> target - n <span className="text-[#c4a1ff]">in</span> seen:</p>
			<Cursor name="Asha" color="#ff9b71" className="left-40 top-11" />
			<Cursor name="Leo" color="#7bd88f" className="left-72 top-24 [animation-delay:-3s]" />
		</div>
	);
}

export function RunArt() {
	return (
		<div className={frame} aria-hidden>
			<p className="text-white/40">Input</p>
			<p>2 7 11 15</p>
			<p className="mt-3 text-white/40">Output</p>
			<p className="text-[#7bd88f]">[0, 1]<span className="blink ml-1 inline-block h-4 w-2 translate-y-0.5 bg-white/70" /></p>
		</div>
	);
}

export function InterviewArt() {
	return (
		<div className={`${frame} flex flex-col items-center justify-center`} aria-hidden>
			<p className="font-sans text-6xl font-semibold tabular-nums tracking-[-0.05em] text-white">24:59</p>
			<p className="mt-3 font-sans text-white/50">Longest common prefix</p>
		</div>
	);
}

export function PlaybackArt() {
	return (
		<div className={`${frame} flex flex-col justify-end`} aria-hidden>
			<div className="mb-4 flex h-16 items-end gap-1">
				{[3, 5, 9, 6, 2, 1, 4, 8, 10, 7, 5, 3, 1, 2, 6, 9, 8, 4, 6, 3].map((height, i) => (
					<span key={i} className="flex-1 rounded-full bg-white/25" style={{ height: `${height * 10}%` }} />
				))}
			</div>
			<div className="h-1.5 rounded-full bg-white/20">
				<div className="scrub h-full w-1/2 rounded-full bg-[#ff9b71]" />
			</div>
		</div>
	);
}
