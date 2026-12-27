import Link from "next/link";
import { Button } from "@/components/ui/button";
import Logo from "./Logo";

const LINKS = [
	{ href: "#features", label: "Features" },
	{ href: "#how-it-works", label: "How it works" },
	{ href: "#questions", label: "Questions" },
];

export default function SiteHeader() {
	return (
		<header className="sticky top-3 z-40 px-3 md:top-5 md:px-6">
			<div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between rounded-2xl border-2 bg-paper/85 pl-4 pr-2.5 backdrop-blur-md md:pl-6">
				<Link href="/" aria-label="ConcUsers home">
					<Logo />
				</Link>
				<nav className="hidden gap-1 md:flex">
					{LINKS.map(({ href, label }) => (
						<a
							key={href}
							href={href}
							className="rounded-lg px-4 py-2 font-medium transition-colors hover:bg-stone"
						>
							{label}
						</a>
					))}
				</nav>
				<Button asChild>
					<Link href="/collab/createCollab">Start a space</Link>
				</Button>
			</div>
		</header>
	);
}
