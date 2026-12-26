/** Two text cursors side by side: two people in the same line of code. */
export default function Logo({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 40 40" fill="currentColor" className={className} aria-hidden>
			<path d="M4 4h14v6h-4v20h4v6H4v-6h4V10H4z" />
			<path d="M22 4h14v6h-4v20h4v6H22v-6h4V10h-4z" opacity="0.55" />
		</svg>
	);
}
