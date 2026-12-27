import Link from "next/link";
import Logo from "./Logo";
import Ribbons from "./Ribbons";

/** The pages for getting into a space: a title, a short introduction and a form. */
export default function EntryLayout({
	title,
	intro,
	children,
}: {
	title: React.ReactNode;
	intro: React.ReactNode;
	children?: React.ReactNode;
}) {
	return (
		<main className="flex min-h-screen flex-col overflow-hidden">
			<header className="px-5 py-6 md:px-10">
				<Link href="/" aria-label="ConcUsers home" className="inline-block">
					<Logo />
				</Link>
			</header>
			<div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-8">
				<h1 className="display text-center">{title}</h1>
				<p className="mx-auto mt-5 max-w-md text-center text-lg leading-snug text-muted-foreground">
					{intro}
				</p>
				{children && <div className="mt-10">{children}</div>}
			</div>
			<Ribbons variant="strip" className="mt-6 h-40 shrink-0 md:h-52" />
		</main>
	);
}
