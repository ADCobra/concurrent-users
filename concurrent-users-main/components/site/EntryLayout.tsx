import Link from "next/link";
import HeroField from "./HeroField";
import Logo from "./Logo";

/** The create and join pages: a dark panel with a big title, and a white card. */
export default function EntryLayout({
	title,
	intro,
	children,
}: {
	title: string;
	intro: string;
	children: React.ReactNode;
}) {
	return (
		<main className="grid min-h-screen gap-1.5 p-1.5 lg:grid-cols-[1.25fr_1fr]">
			<section className="relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-[28px] bg-black p-6 text-white md:p-10">
				<HeroField className="absolute inset-0 h-full w-full opacity-70" />
				<div className="absolute inset-0 bg-gradient-to-t from-black via-black/50 to-transparent" />
				<Link href="/" aria-label="ConcUsers home" className="relative w-fit">
					<Logo className="h-9 w-9" />
				</Link>
				<div className="relative">
					<h1 className="giant max-w-[6ch]">{title}</h1>
					<p className="mt-6 max-w-md text-lg leading-snug text-white/70">{intro}</p>
				</div>
			</section>
			<section className="panel flex items-center justify-center p-6 md:p-10">
				<div className="w-full max-w-md">{children}</div>
			</section>
		</main>
	);
}
