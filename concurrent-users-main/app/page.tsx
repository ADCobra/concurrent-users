import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
	CursorsArt,
	InterviewArt,
	PlaybackArt,
	RunArt,
} from "@/components/site/FeatureArt";
import HeroField from "@/components/site/HeroField";
import RollText from "@/components/site/RollText";
import SiteHeader from "@/components/site/SiteHeader";

const FEATURES = [
	{
		title: "Type at the same time",
		text: "Everyone's edits merge as they happen, and you can see who is typing where.",
		art: <CursorsArt />,
	},
	{
		title: "Run it together",
		text: "Give the program some input, press Run, and everyone sees the same output.",
		art: <RunArt />,
	},
	{
		title: "Stay on the clock",
		text: "Pin the problem next to the code and count down on a timer everyone shares.",
		art: <InterviewArt />,
	},
	{
		title: "Watch it back",
		text: "Replay the whole session afterwards, edit by edit, with the chat alongside.",
		art: <PlaybackArt />,
	},
];

const STEPS = [
	{
		title: "Open a space",
		text: "Type your name and you have a space. You are its host.",
	},
	{
		title: "Send the link",
		text: "Whoever opens it picks a name and joins. You decide whether new people can edit, only watch, or not come in at all.",
	},
	{
		title: "Code and talk",
		text: "Write in JavaScript, Python, C, Rust or Java, run it, and chat beside the code.",
	},
	{
		title: "Look back",
		text: "Your code stays in the space for next time, and the host can replay how it came together.",
	},
];

const QUESTIONS = [
	{
		question: "Does anyone need an account?",
		answer:
			"No. You pick a name, and your browser remembers that you belong in the space. If you clear your browser's data or change browsers, you'll join as a new person.",
	},
	{
		question: "Who can edit the code?",
		answer:
			"That's up to the host, who can make anyone view-only, remove them, or stop new people from joining.",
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

function SectionTitle({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="rise mb-14 grid gap-4 md:mb-20 md:grid-cols-[196px_1fr]">
			<p className="pt-2 opacity-60">{label}</p>
			<h2 className="display">{children}</h2>
		</div>
	);
}

export default function Home() {
	return (
		<main>
			<SiteHeader />

			<div className="p-1.5" data-dark>
				<section className="relative flex min-h-[calc(100svh-12px)] flex-col justify-end overflow-hidden rounded-[28px] bg-black p-5 text-white md:p-9">
					<HeroField className="absolute inset-0 h-full w-full" />
					<div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
					<div className="relative">
						<div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:gap-6">
							<h1 className="-ml-1 text-[17.5vw] font-semibold leading-[0.9] tracking-[-0.065em] lg:text-[14.5vw]">
								ConcUsers
							</h1>
							<p className="max-w-[17rem] text-lg leading-snug lg:pb-3">
								One code editor, everyone in it, at the same time
							</p>
						</div>
						<ul className="mt-8 flex flex-wrap gap-x-10 gap-y-1 text-lg">
							<li>5 languages</li>
							<li>No sign-up</li>
							<li>Live cursors</li>
						</ul>
						<div className="mt-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
							<p className="max-w-lg text-lg leading-snug">
								Interviews and pair programming without the screen share.{" "}
								<span className="text-white/60">
									Open a space, send the link, then write, run and talk through
									the code together.
								</span>
							</p>
							<div className="w-full rounded-[24px] bg-white p-6 text-black sm:w-72">
								<p className="text-sm text-black/60">Have an interview now?</p>
								<p className="mt-1 text-xl">Be in a space in seconds</p>
								<Button asChild className="mt-6 w-full justify-between">
									<Link href="/collab/createCollab">
										<RollText>Start a space</RollText>
										<span className="h-2.5 w-2.5 rounded-full bg-white" />
									</Link>
								</Button>
							</div>
						</div>
					</div>
				</section>
			</div>

			<section id="features" className="mx-auto max-w-[1400px] px-5 py-24 md:px-9 md:py-32">
				<SectionTitle label="Features">
					Everything an interview needs,{" "}
					<span className="text-black/55">in one window</span>
				</SectionTitle>
				<div className="grid gap-1.5 md:grid-cols-2">
					{FEATURES.map(({ title, text, art }) => (
						<article key={title} className="panel rise flex flex-col gap-10 p-6 md:p-8">
							{art}
							<div>
								<h3 className="text-2xl font-semibold tracking-[-0.05em]">{title}</h3>
								<p className="mt-2 max-w-md leading-snug text-muted-foreground">{text}</p>
							</div>
						</article>
					))}
				</div>
			</section>

			<section id="how-it-works" data-dark className="bg-[#0a0a0a] py-24 text-white md:py-32">
				<div className="mx-auto max-w-[1400px] px-5 md:px-9">
					<SectionTitle label="How it works">From link to code</SectionTitle>
					{STEPS.map(({ title, text }, i) => (
						<details
							key={title}
							name="steps"
							open={i === 0}
							className="group border-t border-white/15 last-of-type:border-b"
						>
							<summary className="grid cursor-pointer list-none grid-cols-[48px_1fr_40px] items-center py-5 text-lg md:grid-cols-[196px_1fr_40px]">
								<span className="text-white/60">{String(i + 1).padStart(3, "0")}</span>
								{title}
								<span className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 transition-transform duration-300 group-open:rotate-45">
									<Plus className="h-5 w-5" aria-hidden />
								</span>
							</summary>
							<p className="max-w-2xl pb-8 pl-12 pr-12 leading-snug text-white/60 md:pl-[196px]">
								{text}
							</p>
						</details>
					))}
				</div>
			</section>

			<section id="questions" className="mx-auto max-w-[1400px] px-5 py-24 md:px-9 md:py-32">
				<h2 className="giant rise mb-12">Questions</h2>
				<div className="grid gap-1.5">
					{QUESTIONS.map(({ question, answer }) => (
						<details key={question} className="panel group">
							<summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-6 text-lg md:px-8">
								{question}
								<Plus className="h-5 w-5 shrink-0 transition-transform duration-300 group-open:rotate-45" aria-hidden />
							</summary>
							<p className="max-w-2xl px-6 pb-8 leading-snug text-muted-foreground md:px-8">
								{answer}
							</p>
						</details>
					))}
				</div>
			</section>

			<footer data-dark className="bg-[#0a0a0a] px-5 pb-8 pt-24 text-white md:px-9 md:pt-32">
				<div className="mx-auto max-w-[1400px]">
					<p className="giant rise">
						Let&apos;s
						<br />
						code
					</p>
					<Button asChild size="lg" variant="light" className="mt-12">
						<Link href="/collab/createCollab">
							<RollText>Start a space</RollText>
						</Link>
					</Button>
					<p className="mt-24 border-t border-white/15 pt-6 text-sm text-white/60">
						ConcUsers
					</p>
				</div>
			</footer>
		</main>
	);
}
