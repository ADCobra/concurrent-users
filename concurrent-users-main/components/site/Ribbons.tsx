"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type Ribbon = {
	path: string;
	color: string;
	textColor: string;
	width: number;
	text: string;
	mono?: boolean;
	/** Units a second. */
	speed: number;
};

/** What people say while they work: three voices, each in their own colour. */
const VOICES: Omit<Ribbon, "path" | "width">[] = [
	{
		color: "#ffb38f",
		textColor: "#1c1b17",
		text: "Should we sort the list first? Hmm, that would cost us the positions. What if I keep a map? ",
		speed: 26,
	},
	{
		color: "#a3ddb0",
		textColor: "#1c1b17",
		text: "Can the same number be used twice? Good question, no. And is there always an answer? Yes, exactly one. ",
		speed: 20,
	},
	{
		color: "#a9c6ff",
		textColor: "#1c1b17",
		text: "So for each number, look up what's missing. Nice, that's one pass. Let's try it with the first example. ",
		speed: 32,
	},
];
const CODE: Omit<Ribbon, "path" | "width"> = {
	color: "#1c1b17",
	textColor: "#fdfbe8",
	text: "seen = {}   for i, n in enumerate(numbers):   if target - n in seen:   return seen[target - n], i   seen[n] = i   ",
	mono: true,
	speed: 30,
};

/** Three voices weave together and come out as one line of code. */
const HERO: Ribbon[] = [
	{
		...VOICES[0],
		width: 40,
		path: "M-60 60 C 130 20, 200 250, 370 250 S 560 60, 730 190",
	},
	{
		...VOICES[1],
		width: 40,
		path: "M-60 200 C 90 230, 190 60, 340 90 S 540 300, 730 190",
	},
	{
		...VOICES[2],
		width: 40,
		path: "M-60 330 C 120 350, 190 160, 330 170 S 560 200, 730 190",
	},
	{
		...CODE,
		width: 54,
		path: "M720 190 C 860 190, 910 70, 1060 80 S 1240 330, 1380 290 S 1480 200, 1520 190",
	},
];
/** The same idea as a single strip, for the bottom of a page. */
const STRIP: Ribbon[] = [
	{ ...VOICES[0], width: 36, path: "M-60 150 C 220 20, 420 40, 720 130 S 1240 210, 1500 60" },
	{ ...VOICES[2], width: 36, path: "M-60 60 C 240 200, 480 210, 760 120 S 1260 10, 1500 150" },
	{ ...CODE, width: 44, path: "M-60 210 C 300 130, 520 110, 760 160 S 1240 230, 1500 200" },
];

const REPEATS = 6;

export default function Ribbons({
	variant = "hero",
	className,
}: {
	variant?: "hero" | "strip";
	className?: string;
}) {
	const svgRef = useRef<SVGSVGElement>(null);
	const ribbons = variant === "hero" ? HERO : STRIP;

	useEffect(() => {
		const svg = svgRef.current;
		if (!svg) return;
		const still = window.matchMedia("(prefers-reduced-motion: reduce)");
		const lines = [...svg.querySelectorAll("textPath")];
		let frame = 0;
		let visible = false;

		const move = (now: number) => {
			lines.forEach((line, i) => {
				// The text repeats, so moving it by one copy at most looks endless.
				const length = line.getComputedTextLength() / REPEATS;
				if (!length) return; // Not on the screen any more.
				const moved = still.matches ? 0 : ((now / 1000) * ribbons[i].speed) % length;
				line.setAttribute("startOffset", String(moved - length));
			});
			if (visible && !still.matches) frame = requestAnimationFrame(move);
		};
		const restart = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(move);
		};
		const inView = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			restart();
		});
		inView.observe(svg);
		still.addEventListener("change", restart);
		return () => {
			cancelAnimationFrame(frame);
			inView.disconnect();
			still.removeEventListener("change", restart);
		};
	}, [ribbons]);

	return (
		<svg
			ref={svgRef}
			viewBox={variant === "hero" ? "0 0 1440 400" : "0 0 1440 260"}
			preserveAspectRatio="xMidYMid slice"
			className={cn("block w-full overflow-visible", className)}
			aria-hidden
		>
			{ribbons.map(({ path, color, textColor, width, text, mono }, i) => (
				<g key={i} fill="none">
					{/* A gap in the background's colour, so that a ribbon looks like it passes over the last. */}
					<path d={path} stroke="hsl(var(--ribbon-gap, var(--paper)))" strokeWidth={width + 10} />
					<path id={`ribbon-${variant}-${i}`} d={path} stroke={color} strokeWidth={width} />
					<text
						fill={textColor}
						dy={width * 0.14}
						className={mono ? "font-mono" : "font-sans font-medium"}
						style={{ fontSize: width * 0.42, whiteSpace: "pre" }}
					>
						<textPath href={`#ribbon-${variant}-${i}`} startOffset="0">
							{text.repeat(REPEATS)}
						</textPath>
					</text>
				</g>
			))}
		</svg>
	);
}
