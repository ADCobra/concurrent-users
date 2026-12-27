"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Lock, UserPlus } from "lucide-react";
import BackToStart from "@/components/site/BackToStart";
import EntryLayout from "@/components/site/EntryLayout";
import { LogoMark } from "@/components/site/Logo";
import { Button } from "@/components/ui/button";
import { panelProps, Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { describeError, getPlayback } from "@/lib/api";
import { useAssistant } from "@/lib/assistant";
import { accessKey, readStored, writeStored } from "@/lib/browser-storage";
import {
	startCollabSession,
	type ChatMessage,
	type CollabSession,
	type ConnectionStatus,
	type SpaceState,
} from "@/lib/collab-session";
import { downloadText } from "@/lib/download";
import { switchAccess } from "@/lib/host-access";
import { findLanguage } from "@/lib/languages";
import { cursorStyles } from "@/lib/member-style";
import { buildReport } from "@/lib/report";
import { getCode, getNotes, getScorecard, getSettings } from "@/lib/space-doc";
import { useVoiceCall } from "@/lib/use-voice-call";
import Assistant from "./Assistant";
import CallControl from "./CallControl";
import Chat from "./Chat";
import InviteDialog from "./InviteDialog";
import LibraryDialog from "./LibraryDialog";
import Notes from "./Notes";
import People from "./People";
import Problem from "./Problem";
import Results from "./Results";
import TestsDialog from "./TestsDialog";
import TimerControl from "./TimerControl";

const EditorMessage = ({ children }: { children: string }) => (
	<p className="p-6 text-muted-foreground">{children}</p>
);
const Editor = dynamic(() => import("./Editor"), {
	ssr: false,
	loading: () => <EditorMessage>Loading the editor...</EditorMessage>,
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
const REFUSED_ACTIONS: Record<string, string> = {
	offline: "You're offline. Try again when you're connected.",
	"space-full": "This space is full. Start a new one to keep going.",
	"too-fast": "That was a lot at once. Wait a few seconds, then try again.",
	"already-running": "Something is running in this space already. Try again in a moment.",
};

const HostsOnly = ({ children }: { children: string }) => (
	<>
		{children}
		<Lock className="h-3.5 w-3.5" aria-label="(only for hosts)" />
	</>
);

type SideTab = "people" | "chat" | "notes" | "assistant";
type OpenDialog = "invite" | "library" | "tests";

export default function Space({ collabId }: { collabId: string }) {
	const { toast } = useToast();
	/** Null until this person is in, and again while a copy that went wrong is replaced. */
	const [session, setSession] = useState<CollabSession | null>(null);
	/** Goes up when this copy of the space has to be thrown away and fetched again. */
	const [attempt, setAttempt] = useState(0);
	const [status, setStatus] = useState<ConnectionStatus>("connecting");
	const [me, setMe] = useState({ id: "", canRunCode: false, canAssist: false });
	const [space, setSpace] = useState<SpaceState | null>(null);
	const [clockOffset, setClockOffset] = useState(0);
	const [chat, setChat] = useState<ChatMessage[]>([]);
	const [languageId, setLanguageId] = useState<unknown>();
	const [refused, setRefused] = useState("");
	const [tab, setTab] = useState<SideTab>("people");
	const [chatSeen, setChatSeen] = useState(0);
	const [dialog, setDialog] = useState<OpenDialog | null>(null);
	const names = useRef<Map<string, string> | null>(null);

	const showProblem = useCallback(
		(title: string) => void toast({ variant: "destructive", title }),
		[toast],
	);
	const voice = useVoiceCall(session, showProblem);
	const assistant = useAssistant(session);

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

		let token: string | null = null;
		const newSession = startCollabSession({
			collabId,
			getToken: () => (token = readStored(accessKey(collabId))) ?? "",
			onStatus: setStatus,
			onJoined: ({ myId, canRunCode, canAssist, chat: messages }) => {
				setMe({ id: myId, canRunCode, canAssist });
				setChat(messages);
				setSession(newSession);
			},
			onState: (state) => {
				announceChanges(state);
				setClockOffset(state.now - Date.now());
				setSpace(state);
			},
			onChat: (message) => setChat((messages) => [...messages, message]),
			onRefused: (error) => {
				newSession.stop();
				setSession(null); // Leaves the voice call too, which turns the microphone off.
				const lostAccess = error === "no-access" || error === "access-reset";
				// The host link may have been replaced from this browser.
				if (lostAccess && switchAccess(collabId, token)) setAttempt((count) => count + 1);
				// Without access that works, they have to join again from the start.
				else if (error === "no-access") writeStored(accessKey(collabId), null);
				else setRefused(describeError(error));
			},
			onEditRefused: (error) => {
				showProblem(REFUSED_EDITS[error] ?? "Your last change couldn't be saved.");
				setAttempt((count) => count + 1);
			},
		});
		const settings = getSettings(newSession.doc);
		settings.observe(() => setLanguageId(settings.get("language")));
		return () => {
			names.current = null;
			setSession(null);
			newSession.stop();
		};
	}, [collabId, attempt, toast, showProblem]);

	if (refused) {
		return (
			<EntryLayout title={<>Can’t open <em>this space</em></>} intro={refused}>
				<BackToStart />
			</EntryLayout>
		);
	}

	const role = space?.members.find((member) => member.id === me.id)?.role ?? "viewer";
	const isHost = role === "host";
	const canEdit = role !== "viewer";
	const language = findLanguage(languageId);
	const tests = space?.tests ?? [];
	const run = space?.run ?? null;
	const call = space?.call ?? [];
	const unread = tab === "chat" ? 0 : Math.max(0, chat.length - chatSeen);

	/** Resolves to an error code, or null if it worked. */
	const ask = async (event: string, payload?: unknown) =>
		session ? session.send(event, payload) : "offline";

	/** The same, but shows the error. Resolves to whether it worked. */
	async function send(event: string, payload?: unknown) {
		const error = await ask(event, payload);
		if (error) showProblem(REFUSED_ACTIONS[error] ?? "That didn't work. Please try again.");
		return !error;
	}

	function showTab(next: SideTab) {
		setTab(next);
		setChatSeen(chat.length);
	}

	async function downloadReport() {
		if (!session) return;
		// People who have left are only in the history.
		const joined = await getPlayback(collabId, readStored(accessKey(collabId)) ?? "").then(
			({ events }) => events.filter(({ kind }) => kind === "joined").map(({ data }) => String(data?.name)),
			() => [],
		);
		const present = space?.members.map(({ name }) => name) ?? [];
		const today = new Date();
		const report = buildReport({
			date: today.toLocaleDateString([], { dateStyle: "long" }),
			people: [...new Set([...joined, ...present])],
			problem: space?.problem ?? "",
			language,
			code: getCode(session.doc).toString(),
			tests,
			run,
			scores: getScorecard(session.hostDoc).toJSON(),
			notes: getNotes(session.hostDoc).toString(),
		});
		downloadText(`interview-${today.toLocaleDateString("en-CA")}.md`, report);
	}

	return (
		<div className="flex min-h-screen flex-col gap-2 p-2 lg:h-screen">
			<style>{cursorStyles(space?.members ?? [])}</style>

			<header className="panel flex flex-wrap items-center gap-2 px-4 py-2.5">
				<LogoMark className="mr-1 h-8 w-8" />
				<div className="mr-auto">
					<h1 className="text-lg font-bold leading-tight tracking-[-0.03em]">ConcUsers</h1>
					<p role="status" className="text-xs text-muted-foreground">{STATUS_TEXT[status]}</p>
				</div>
				<TimerControl
					timer={space?.timer ?? null}
					clockOffset={clockOffset}
					isHost={isHost}
					onChange={(change) => send("timer", change)}
				/>
				<CallControl voice={voice} count={call.length} disabled={!session} />
				<Button variant="secondary" disabled={!space} onClick={() => setDialog("invite")}>
					<UserPlus className="hidden h-4 w-4 sm:block" aria-hidden />
					Invite
				</Button>
				{isHost && (
					<Button variant="ghost" className="px-3" asChild>
						<Link href={`/collab/playback/${collabId}`} target="_blank">Replay</Link>
					</Button>
				)}
				<Button variant="ghost" className="px-3" asChild>
					<Link href="/">Leave</Link>
				</Button>
			</header>

			{/* On phones everything is one column, in the order of the order-* classes. */}
			<main className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
				<div className="contents min-h-0 min-w-0 flex-1 flex-col gap-2 lg:flex">
					<div className="order-2 h-[70vh] overflow-hidden rounded-2xl border-2 bg-card lg:h-auto lg:min-h-0 lg:flex-1">
						{session && space ? (
							<Editor
								session={session}
								language={language}
								starters={space.starters}
								canEdit={canEdit}
								canRun={me.canRunCode}
								isRunning={Boolean(run?.running || space.growth?.running)}
								onRun={() => send("run")}
								onProblem={showProblem}
							/>
						) : (
							<EditorMessage>Opening the space...</EditorMessage>
						)}
					</div>
					{session && space && (
						<Results
							key={session.doc.guid}
							session={session}
							tests={tests}
							run={run}
							growth={space.growth ?? null}
							canMeasureGrowth={Boolean(space.canMeasureGrowth)}
							isHost={isHost}
							canEdit={canEdit}
							canRun={me.canRunCode}
							onEditTests={() => setDialog("tests")}
							onMeasureGrowth={() => send("check-growth")}
							className="order-3 lg:h-[264px]"
						/>
					)}
				</div>

				<div className="contents min-h-0 shrink-0 flex-col gap-2 lg:flex lg:w-[360px] xl:w-[420px]">
					{space && (
						<Problem
							problem={space.problem}
							isHost={isHost}
							onSave={(problem) => send("set-problem", { problem })}
							onOpenLibrary={() => setDialog("library")}
							className="order-1 lg:max-h-[45%]"
						/>
					)}
					<section className="panel order-4 flex h-[560px] flex-col overflow-hidden lg:h-auto lg:min-h-0 lg:flex-1">
						<div className="p-3">
							<Tabs
								name="side"
								label="Side panel"
								current={tab}
								onChange={showTab}
								tabs={[
									{ id: "people", label: `People ${space?.members.length ?? ""}` },
									{ id: "chat", label: `Chat${unread ? ` (${unread} new)` : ""}` },
									...(isHost ? [{ id: "notes" as const, label: <HostsOnly>Notes</HostsOnly> }] : []),
									...(isHost && me.canAssist
										? [{ id: "assistant" as const, label: <HostsOnly>AI</HostsOnly> }]
										: []),
								]}
							/>
						</div>
						<div {...panelProps("side", tab)} className="min-h-0 flex-1">
							{tab === "people" && (
								<People
									members={space?.members ?? []}
									call={call}
									voice={voice}
									myId={me.id}
									isHost={isHost}
									canAssist={me.canAssist}
									joining={space?.joining ?? "editor"}
									onChange={send}
								/>
							)}
							{tab === "chat" && (
								<Chat messages={chat} myId={me.id} onSend={(text) => send("chat", { text })} />
							)}
							{tab === "notes" && session && (
								<Notes key={session.doc.guid} session={session} onDownload={downloadReport} />
							)}
							{tab === "assistant" && session && (
								<Assistant key={session.doc.guid} session={session} controls={assistant} />
							)}
						</div>
					</section>
				</div>
			</main>

			{dialog === "invite" && space && (
				<InviteDialog
					collabId={collabId}
					isHost={isHost}
					joining={space.joining}
					send={ask}
					onClose={() => setDialog(null)}
				/>
			)}
			{dialog === "library" && session && space && (
				<LibraryDialog
					session={session}
					willReplace={Boolean(space.problem || tests.length || getCode(session.doc).length)}
					onClose={() => setDialog(null)}
				/>
			)}
			{dialog === "tests" && (
				<TestsDialog
					tests={tests}
					onSave={(next) => ask("set-tests", { tests: next })}
					onClose={() => setDialog(null)}
				/>
			)}
		</div>
	);
}
