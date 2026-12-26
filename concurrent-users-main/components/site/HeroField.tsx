"use client";
import { useEffect, useRef } from "react";

const ACCENTS = ["#ff9b71", "#7bd88f", "#8ab4ff", "#ff8fc7", "#ffd866"];
const COLUMNS = 34;
const ROWS = 20;

/** A dark field of text cursors that a slow wave of light passes over. */
function draw(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
	ctx.clearRect(0, 0, width, height);
	// Far rows first, so that near ones overlap them.
	for (let row = 0; row < ROWS; row++) {
		const depth = row / (ROWS - 1);
		const scale = 0.25 + depth * depth * 1.5;
		const spacing = (width / COLUMNS) * (0.75 + depth * 1.1);
		const baseY = height * (0.12 + 0.95 * depth * depth);
		for (let column = 0; column < COLUMNS; column++) {
			const across = column - (COLUMNS - 1) / 2 + (row % 2) * 0.5;
			const x = width / 2 + across * spacing;
			if (x < -40 || x > width + 40) continue;
			const wave =
				Math.sin(across * 0.32 + time * 0.5 + row * 0.45) *
				Math.cos(row * 0.38 - time * 0.35);
			const light = Math.max(0, wave);
			const size = 30 * scale;
			const y = baseY - wave * 16 * scale;
			const accent = (row * 7 + column * 13) % 61;
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(wave * 0.35);
			ctx.globalAlpha = (0.35 + 0.65 * depth) * (0.45 + 0.55 * light);
			ctx.fillStyle =
				accent < ACCENTS.length && light > 0.25
					? ACCENTS[accent]
					: `hsl(222 22% ${15 + light * 50}%)`;
			ctx.beginPath();
			ctx.roundRect(-size * 0.13, -size, size * 0.26, size * 2, size * 0.13);
			ctx.roundRect(-size * 0.45, -size, size * 0.9, size * 0.24, size * 0.12);
			ctx.roundRect(-size * 0.45, size * 0.76, size * 0.9, size * 0.24, size * 0.12);
			ctx.fill();
			ctx.restore();
		}
	}
}

export default function HeroField({ className }: { className?: string }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const ctx = canvas?.getContext("2d");
		if (!canvas || !ctx) return;

		const still = window.matchMedia("(prefers-reduced-motion: reduce)");
		let frame = 0;
		let visible = true;

		const render = (now: number) => {
			draw(ctx, canvas.clientWidth, canvas.clientHeight, now / 1000);
			if (visible && !still.matches) frame = requestAnimationFrame(render);
		};
		const restart = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(render);
		};
		const resize = new ResizeObserver(() => {
			const ratio = Math.min(window.devicePixelRatio, 2);
			canvas.width = canvas.clientWidth * ratio;
			canvas.height = canvas.clientHeight * ratio;
			ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
			restart();
		});
		const inView = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) restart();
		});
		resize.observe(canvas);
		inView.observe(canvas);
		still.addEventListener("change", restart);
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			inView.disconnect();
			still.removeEventListener("change", restart);
		};
	}, []);

	return <canvas ref={canvasRef} className={className} aria-hidden />;
}
