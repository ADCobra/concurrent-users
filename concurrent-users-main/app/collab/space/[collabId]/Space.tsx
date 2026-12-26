"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useToast } from "@/components/ui/use-toast";
import {
	startCollabSession,
	type CollabSession,
	type ConnectionStatus,
	type Member,
} from "@/lib/collab-session";
import { getCode, getSettings } from "@/lib/collab-sync";
import { findLanguage } from "@/lib/languages";
import { cursorStyles } from "@/lib/member-style";
import SideBar from "./SideBar";

const CodeEditor = dynamic(() => import("./Editor"), {
	ssr: false,
	loading: () => <p className=" p-4">Loading editor...</p>,
});

export default function Space({
	collabId,
	userName,
}: {
	collabId: string;
	userName: string;
}) {
	const { toast } = useToast();
	const [session, setSession] = useState<CollabSession | null>(null);
	const [status, setStatus] = useState<ConnectionStatus>("connecting");
	const [members, setMembers] = useState<Member[]>([]);
	const [langName, setLangName] = useState<unknown>();
	const lang = findLanguage(langName);

	useEffect(() => {
		const newSession = startCollabSession({
			collabId,
			userName,
			onStatus: setStatus,
			onMembers: setMembers,
			onJoined: (name) => toast({ title: `${name} joined the Collab-Space` }),
			onLeft: (name) => toast({ title: `${name} left the Collab-Space` }),
			onTooLarge: () =>
				toast({
					variant: "destructive",
					title: "This file is too large to share",
					description: "Your latest changes aren't reaching other members.",
				}),
		});
		const settings = getSettings(newSession.doc);
		settings.observe(() => setLangName(settings.get("language")));
		// The session holds a live connection, so it can only be created here.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		setSession(newSession);
		return () => newSession.stop();
	}, [collabId, userName, toast]);

	// The backend forgets spaces when it restarts, so an old link may lead nowhere.
	useEffect(() => {
		const controller = new AbortController();
		fetch(
			`${process.env.NEXT_PUBLIC_API_URI}/collab/getActiveUsers?id=${encodeURIComponent(collabId)}`,
			{ signal: controller.signal },
		)
			.then((resp) => {
				if (!resp.ok) {
					toast({
						variant: "destructive",
						title: "This Collab-Space may have expired",
						description:
							"New members can't join with its link. Create a new space to invite people.",
					});
				}
			})
			.catch(() => {
				// Being offline already shows in the connection status.
			});
		return () => controller.abort();
	}, [collabId, toast]);

	return (
		<div>
			<style>{cursorStyles(members)}</style>
			<div className=" mt-2 ml-2 mb-4 ">
				<h1 className=" text-3xl font-bold">ConcUsers</h1>
			</div>
			<div className=" md:flex">
				<div className="md:h-[90vh] md:w-[75%] h-[60vh] md:border-blue-400 border-2">
					{session && <CodeEditor session={session} lang={lang.name} />}
				</div>
				<SideBar
					members={members}
					status={status}
					lang={lang}
					onLangChange={(name) =>
						session && getSettings(session.doc).set("language", name)
					}
					getCodeText={() => (session ? getCode(session.doc).toString() : "")}
				/>
			</div>
		</div>
	);
}
