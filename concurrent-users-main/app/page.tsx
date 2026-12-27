import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	CallArt,
	CursorsArt,
	LibraryArt,
	NotesArt,
	ReplayArt,
	TestsArt,
} from "@/components/site/FeatureArt";
import Logo, { LogoMark } from "@/components/site/Logo";
import Ribbons from "@/components/site/Ribbons";
import SiteHeader from "@/components/site/SiteHeader";
import { cn } from "@/lib/utils";
import spaceScreenshot from "@/public/space.png";

const FEATURES = [
	{
		title: "Type at the same time",
		text: "Everyone's edits merge as they happen, and you can see who is typing where.",
		art: <CursorsArt />,
		style: "bg-stone md:col-span-7",
	},
	{
		title: "Talk while you type",
		text: "Start a voice call right in the space, so nobody has to open a second app.",
		art: <CallArt />,
		style: "bg-lilac md:col-span-5",
	},
	{
		title: "Let the tests decide",
		text: "Add inputs and the output you expect. Run shows which ones pass, and you can keep some hidden.",
		art: <TestsArt />,
		style: "bg-[#ffd9c4] md:col-span-5",
	},
	{
		title: "Skip the blank page",
		text: "Pick a ready-made problem. It comes with tests, and with starter code in all five languages.",
		art: <LibraryArt />,
		style: "bg-stone md:col-span-7",
	},
	{
		title: "Notes only you can see",
		text: "Score as you go and write down what you notice. Afterwards, download it with the final code.",
		art: <NotesArt />,
		style: "bg-[#cfe6d6] md:col-span-7",
	},
	{
		title: "Watch it back",
		text: "Replay the whole session, edit by edit, with the chat alongside.",
		art: <ReplayArt />,
		style: "bg-ink text-paper md:col-span-5",
	},
];

const STEPS = [
	{
		title: "Open a space",
		text: "Type your name and you have a space. You are its host, and a private link gets you back in from any device.",
	},
	{
		title: "Send the link",
		text: "Whoever opens it picks a name and joins. You decide whether new people can edit, only watch, or not come in at all.",
	},
	{
		title: "Code and talk",
		text: "Pick a problem or write your own, join the call, and work through it in JavaScript, Python, C, Rust or Java.",
	},
	{
		title: "Look back",
		text: "Your code stays in the space for next time. Hosts can replay how it came together, and download their notes.",
	},
];

const QUESTIONS = [
	{
		question: "Does anyone need an account?",
		answer:
			"No. You pick a name, and your browser remembers that you belong in the space. When you create a space you also get a private host link, which brings your host controls to any other device.",
	},
	{
		question: "Who can edit the code?",
		answer:
			"That's up to the host, who can make anyone view-only, remove them, or stop new people from joining.",
	},
	{
		question: "What can candidates see?",
		answer:
			"The problem, the code, the chat, and the tests you leave visible. For a hidden test they only see whether it passed. Your notes, your scorecard and the replay are only for hosts.",
	},
	{
		question: "Does an AI judge anyone?",
		answer:
			"No. Where it's set up, a host can ask an AI model for follow-up questions, or for a first draft of the scorecard. It gets the problem, the code and the test results, but no names, chat or notes. The host decides what to do with it, and everyone in the space is told that it's there.",
	},
	{
		question: "Is the call recorded?",
		answer: "No. The replay has every edit, run and chat message, but no sound.",
	},
	{
		question: "Which languages can I run?",
		answer: "JavaScript, Python, C, Rust and Java.",
	},
	{
		question: "Is my code saved?",
		answer:
			"Yes. Come back to the same link and it's there. Spaces that nobody opens for a while are deleted.",
	},
	{
		question: "Who can see the replay?",
		answer:
			"Only the host. It shows every edit, run and chat message, so let people know if you plan to use it.",
	},
];

const StartButton = () => (
	<Button asChild size="lg">
		<Link href="/collab/createCollab">Start a space</Link>
	</Button>
);

export default function Home() {
	return (
		<>
			<SiteHeader />
			<main className="overflow-x-clip">
				<section className="px-5 pt-16 text-center md:pt-20">
					<p className="eyebrow">Interviews and pair programming</p>
					<h1 className="display display-lg mx-auto mt-6 max-w-[11ch]">
						One editor, <em>everyone in it.</em>
					</h1>
					<p className="mx-auto mt-11 max-w-xl text-balance text-xl leading-snug md:text-2xl md:leading-snug">
						No screen share, no second app. Open a space, send the link, then
						write, run and talk through the code together.
					</p>
					<div className="mt-9">
						<StartButton />
					</div>
					<p className="mt-5 text-muted-foreground">
						No sign-up. JavaScript, Python, C, Rust and Java.
					</p>
				</section>
				<div className="relative mt-4">
					<Ribbons className="h-[300px] md:h-[400px]" />
					{/* Covers the place where the voices turn into code. */}
					<span className="absolute left-1/2 top-[47.5%] flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-3xl border-2 border-ink bg-lilac md:h-28 md:w-28 md:rounded-[32px]">
						<LogoMark className="h-10 w-10 md:h-14 md:w-14" />
					</span>
				</div>

				<section className="mt-10 rounded-t-[40px] bg-ink px-5 pb-20 pt-20 text-paper md:rounded-t-[80px] md:pb-28 md:pt-28">
					<h2 className="display rise mx-auto max-w-[16ch] text-center">
						Everything an interview needs, <em>in one window.</em>
					</h2>
					<div className="rise mx-auto mt-12 max-w-[1200px] overflow-hidden rounded-2xl border-2 border-paper/20 md:mt-16 md:rounded-3xl">
						<Image
							src={spaceScreenshot}
							sizes="(min-width: 1240px) 1200px, 100vw"
							alt="A space with the problem, the shared code, the test results and the people in the call."
							className="h-auto w-full"
						/>
					</div>
				</section>

				<section id="features" className="mx-auto max-w-[1200px] px-5 py-24 md:px-6 md:py-32">
					<h2 className="display rise max-w-[14ch]">
						Made for two, <em>or a whole panel.</em>
					</h2>
					<div className="mt-12 grid gap-4 md:mt-16 md:grid-cols-12">
						{FEATURES.map(({ title, text, art, style }) => (
							<article
								key={title}
								className={cn("rise flex flex-col gap-10 overflow-hidden rounded-3xl p-6 md:p-9", style)}
							>
								<div className="flex-1">{art}</div>
								<div>
									<h3 className="font-serif text-4xl leading-none tracking-[-0.025em]">{title}</h3>
									<p className="mt-3 max-w-md text-lg leading-snug opacity-75">{text}</p>
								</div>
							</article>
						))}
					</div>
				</section>

				<section id="how-it-works" className="mx-2 rounded-[40px] bg-pine px-5 py-20 text-paper md:mx-4 md:rounded-[80px] md:px-16 md:py-28">
					<div className="mx-auto grid max-w-[1100px] gap-14 lg:grid-cols-[1fr_1.25fr] lg:gap-20">
						<div className="lg:sticky lg:top-32 lg:self-start">
							<h2 className="display rise max-w-[8ch]">
								From link <em>to code.</em>
							</h2>
						</div>
						<ol>
							{STEPS.map(({ title, text }, i) => (
								<li key={title} className="rise grid grid-cols-[56px_1fr] border-t border-paper/25 py-8 md:grid-cols-[88px_1fr]">
									<span className="font-serif text-4xl italic leading-none text-paper/60">{i + 1}</span>
									<div>
										<h3 className="font-serif text-4xl leading-none tracking-[-0.025em]">{title}</h3>
										<p className="mt-3 max-w-md text-lg leading-snug text-paper/75">{text}</p>
									</div>
								</li>
							))}
						</ol>
					</div>
				</section>

				<section id="questions" className="mx-auto grid max-w-[1200px] gap-12 px-5 py-24 md:px-6 md:py-32 lg:grid-cols-[1fr_1.4fr]">
					<h2 className="display rise max-w-[8ch]">
						Before <em>you ask</em>
					</h2>
					<div>
						{QUESTIONS.map(({ question, answer }) => (
							<details key={question} name="questions" className="group border-t-2 last:border-b-2">
								<summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-xl font-medium">
									{question}
									<Plus className="h-5 w-5 shrink-0 transition-transform duration-300 group-open:rotate-45" aria-hidden />
								</summary>
								<p className="max-w-xl pb-7 text-lg leading-snug text-muted-foreground">{answer}</p>
							</details>
						))}
					</div>
				</section>

				<section className="overflow-hidden rounded-t-[40px] bg-stone pt-20 text-center [--ribbon-gap:var(--stone)] md:rounded-t-[80px] md:pt-28">
					<h2 className="display display-lg rise mx-auto max-w-[10ch] px-5">
						Let’s <em>code.</em>
					</h2>
					<div className="mt-10">
						<StartButton />
					</div>
					<Ribbons variant="strip" className="mt-14 h-44 md:h-60" />
				</section>
			</main>
			<footer className="bg-ink px-5 py-8 text-paper md:px-10">
				<Logo className="mx-auto max-w-[1200px]" />
			</footer>
		</>
	);
}
