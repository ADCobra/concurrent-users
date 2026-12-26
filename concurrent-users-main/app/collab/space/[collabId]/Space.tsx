"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Logo from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { describeError } from "@/lib/api";
import { accessKey, writeStored } from "@/lib/browser-storage";
import {
	getSettings,
	startCollabSession,
	type ChatMessage,
	type CollabSession,
	type ConnectionStatus,
	type SpaceState,
} from "@/lib/collab-session";
import { findLanguage } from "@/lib/languages";
import { cursorStyles } from "@/lib/member-style";
import { useCopy } from "@/lib/use-copy";
import Chat from "./Chat";
import People from "./People";
import Problem from "./Problem";
import RunPanel from "./RunPanel";
import TimerControl from "./TimerControl";

const CodeEditor = dynamic(() => import("./Editor"), {
	ssr: false,
	loading: () => <p className="p-6 text-white/60">Loading editor...</p>,
});

const STATUS_TEXT: Record<ConnectionStatus, string> = {
	connecting: "Connecting...",
	connected: "Connected",
	reconnecting: "Connection lost. Reconnecting...",
};

const REFUSED_EDITS: Record<string, string> = {
	"not-allowed": "The host made you view-only, so your last change wasn't kept.",
	"space-full": "This space is full. Start a new one to keep coding.",
	"too-large": "That was too much text to add at once.",
};

export default function Space({ collabId, token }: { collabId: string; token: string }) {
	const { toast } = useToast();
	const { copy, label: copyLabel } = useCopy("Copy invite link");
	const [session, setSession] = useState<CollabSession | null>(null);
	/** Goes up when this copy of the space has to be thrown away and fetched again. */
	const [attempt, setAttempt] = useState(0);
	const [status, setStatus] = useState<ConnectionStatus>("connecting");
	const [me, setMe] = useState({ id: "", canRunCode: false });
	const [space, setSpace] = useState<SpaceState | null>(null);
	const [clockOffset, setClockOffset] = useState(0);
	const [chat, setChat] = useState<ChatMessage[]>([]);
	const [language, setLanguage] = useState<unknown>();
	const [refused, setRefused] = useState("");
	const [tab, setTab] = useState<"people" | "chat">("people");
	const [chatSeen, setChatSeen] = useState(0);
	const names = useRef<Map<string, string> | null>(null);

	useEffect(() => {
		const announceChanges = (state: SpaceState) => {
			const now = new Map(state.members.map((member) => [member.id, member.name]));
			const before = names.current;
			names.current = now;
			if (!before) return;
			now.forEach((name, id) => {
				if (!before.has(id)) toast({ title: `${name} joined` });
			});
			before.forEach((name, id) => {
				if (!now.has(id)) toast({ title: `${name} left` });
			});
		};

		const newSession = startCollabSession({
			collabId,
			token,
			onStatus: setStatus,
			onJoined: ({ myId, canRunCode, chat: messages }) => {
				setMe({ id: myId, canRunCode });
				setChat(messages);
			},
			onState: (state) => {
				announceChanges(state);
				setClockOffset(state.now - Date.now());
				setSpace(state);
			},
			onChat: (message) => setChat((messages) => [...messages, message]),
			onRefused: (error) => {
				newSession.stop();
				// This browser's access no longer works, so join again from the start.
				if (error === "no-access") writeStored(accessKey(collabId), null);
				else setRefused(describeError(error));
			},
			onEditRefused: (error) => {
				toast({
					variant: "destructive",
					title: REFUSED_EDITS[error] ?? "Your last change couldn't be saved.",
				});
				setAttempt((count) => count + 1);
			},
		});
		const settings = getSettings(newSession.doc);
		settings.observe(() => setLanguage(settings.get("language")));
		setSession(newSession);
		return () => {
			names.current = null;
			newSession.stop();
		};
	}, [collabId, token, attempt, toast]);

	if (refused) {
		return (
			<main className="flex min-h-screen flex-col items-start justify-center gap-8 p-6 md:p-16">
				<h1 className="display max-w-2xl">{refused}</h1>
				<Button size="lg" asChild>
					<Link href="/">Back to the start</Link>
				</Button>
			</main>
		);
	}

	const role = space?.members.find((member) => member.id === me.id)?.role ?? "viewer";
	const isHost = role === "host";
	const canEdit = role !== "viewer";
	const lang = findLanguage(language);
	const unread = tab === "chat" ? 0 : Math.max(0, chat.length - chatSeen);

	async function send(event: string, payload?: unknown) {
		const error = await session?.send(event, payload);
		if (error) {
			toast({
				variant: "destructive",
				title:
					error === "offline"
						? "You're offline. Try again when you're connected."
						: "That didn't work. Please try again.",
			});
		}
		return !error;
	}

	function showTab(next: "people" | "chat") {
		setTab(next);
		setChatSeen(chat.length);
	}

	return (
		<div className="flex min-h-screen flex-col gap-1.5 p-1.5 lg:h-screen">
			<style>{cursorStyles(space?.members ?? [])}</style>

			<header className="panel flex flex-wrap items-center gap-x-5 gap-y-3 px-5 py-3">
				<Logo className="h-8 w-8" />
				<div className="mr-auto">
					<h1 className="text-lg font-semibold leading-tight tracking-[-0.04em]">ConcUsers</h1>
					<p role="status" className="text-xs text-muted-foreground">
						{STATUS_TEXT[status]}
					</p>
				</div>
				<TimerControl
					timer={space?.timer ?? null}
					clockOffset={clockOffset}
					isHost={isHost}
					onChange={(change) => send("timer", change)}
				/>
				{isHost && (
					<Button variant="ghost" asChild>
						<Link href={`/collab/playback/${collabId}`} target="_blank">Replay</Link>
					</Button>
				)}
				<Button
					variant="secondary"
					onClick={() => copy(`${window.location.origin}/collab/join/${collabId}`)}
				>
					{copyLabel}
				</Button>
				<Button asChild>
					<Link href="/">Leave</Link>
				</Button>
			</header>

			<div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1.5 lg:grid-cols-[minmax(0,1fr)_380px]">
				<div className="flex min-h-0 flex-col gap-1.5">
					<Problem
						problem={space?.problem ?? ""}
						isHost={isHost}
						onSave={(problem) => send("set-problem", { problem })}
					/>
					<div className="h-[60vh] min-h-0 overflow-hidden rounded-[28px] bg-[#0a0a0a] lg:h-auto lg:flex-1">
						{session && space && (
							<CodeEditor session={session} lang={lang.id} readOnly={!canEdit} />
						)}
					</div>
				</div>

				<div className="flex min-h-0 flex-col gap-1.5">
					{session && (
						<RunPanel
							key={session.doc.guid}
							session={session}
							language={lang}
							run={space?.run ?? null}
							canEdit={canEdit}
							canRunCode={me.canRunCode}
							onRun={() => send("run")}
						/>
					)}
					<section className="panel flex min-h-[300px] flex-1 flex-col overflow-hidden lg:min-h-0">
						<div role="tablist" aria-label="People and chat" className="flex gap-1 p-3">
							{(["people", "chat"] as const).map((id) => (
								<Button
									key={id}
									role="tab"
									id={`tab-${id}`}
									aria-selected={tab === id}
									aria-controls="side-panel"
									size="sm"
									variant={tab === id ? "default" : "ghost"}
									onClick={() => showTab(id)}
								>
									{id === "people"
										? `People ${space?.members.length ?? ""}`
										: `Chat${unread ? ` (${unread} new)` : ""}`}
								</Button>
							))}
						</div>
						<div
							role="tabpanel"
							id="side-panel"
							aria-labelledby={`tab-${tab}`}
							className="min-h-0 flex-1"
						>
							{tab === "people" ? (
								<People
									members={space?.members ?? []}
									myId={me.id}
									isHost={isHost}
									joining={space?.joining ?? "editor"}
									onChange={send}
								/>
							) : (
								<Chat
									messages={chat}
									myId={me.id}
									onSend={(text) => send("chat", { text })}
								/>
							)}
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}
