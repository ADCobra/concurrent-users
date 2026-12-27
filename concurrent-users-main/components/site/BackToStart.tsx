import Link from "next/link";
import { Button } from "@/components/ui/button";

/** The way on from a page that has nothing to show. */
export default function BackToStart() {
	return (
		<div className="text-center">
			<Button size="lg" asChild>
				<Link href="/">Back to the start</Link>
			</Button>
		</div>
	);
}
