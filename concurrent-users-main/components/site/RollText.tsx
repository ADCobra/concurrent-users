/** Text that rolls when the button or link around it is hovered. */
export default function RollText({ children }: { children: string }) {
	return (
		<span className="roll">
			<span data-text={children}>{children}</span>
		</span>
	);
}
