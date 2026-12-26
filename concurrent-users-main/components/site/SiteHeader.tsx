"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Logo from "./Logo";
import RollText from "./RollText";

const LINKS = [
	{ href: "#features", label: "Features" },
	{ href: "#how-it-works", label: "How it works" },
	{ href: "#questions", label: "Questions" },
];

export default function SiteHeader() {
	const [scrolled, setScrolled] = useState(false);
	const [overDark, setOverDark] = useState(true);

	useEffect(() => {
		const update = () => {
			setScrolled(window.scrollY > 40);
			setOverDark(
				[...document.querySelectorAll("[data-dark]")].some((section) => {
					const { top, bottom } = section.getBoundingClientRect();
					return top <= 45 && bottom >= 45;
				}),
			);
		};
		update();
		window.addEventListener("scroll", update, { passive: true });
		window.addEventListener("resize", update);
		return () => {
			window.removeEventListener("scroll", update);
			window.removeEventListener("resize", update);
		};
	}, []);

	return (
		<header
			className={cn(
				"fixed inset-x-0 top-0 z-40 flex items-center justify-between px-6 py-5 transition-colors duration-300 md:px-10 md:py-6",
				overDark ? "text-white" : "text-black",
			)}
		>
			<Link href="/" aria-label="ConcUsers home">
				<Logo className="h-9 w-9" />
			</Link>
			<nav
				className={cn(
					"hidden gap-10 rounded-full px-8 py-2.5 font-semibold transition-colors duration-300 md:flex",
					scrolled && "bg-white text-black shadow-sm",
				)}
			>
				{LINKS.map(({ href, label }) => (
					<a key={href} href={href}>
						<RollText>{label}</RollText>
					</a>
				))}
			</nav>
			<Button asChild variant={overDark ? "light" : "default"}>
				<Link href="/collab/createCollab">
					<RollText>Start a space</RollText>
				</Link>
			</Button>
		</header>
	);
}
