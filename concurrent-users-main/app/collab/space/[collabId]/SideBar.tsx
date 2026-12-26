"use client";
import { useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ConnectionStatus, Member } from "@/lib/collab-session";
import { LANGUAGES, type Language } from "@/lib/languages";
import { memberColor } from "@/lib/member-style";
import { runCode } from "@/lib/run-code";
import OutputTerminal from "./Output";

const STATUS_TEXT: Record<ConnectionStatus, string> = {
	connecting: "Connecting...",
	connected: "Connected",
	reconnecting: "Connection lost. Reconnecting...",
};

export default function SideBar({
	members,
	status,
	lang,
	onLangChange,
	getCodeText,
}: {
	members: Member[];
	status: ConnectionStatus;
	lang: Language;
	onLangChange: (name: string) => void;
	getCodeText: () => string;
}) {
	const [output, setOutput] = useState("Run your code to see its output here.");
	const [isRunning, setRunning] = useState(false);

	async function handleCodeRun() {
		setRunning(true);
		setOutput("Running...");
		setOutput(await runCode(lang, getCodeText()));
		setRunning(false);
	}

	return (
		<div className=" m-6 min-w-0 flex-1">
			<h1 className=" text-2xl font-semibold mb-1"> ConcUsers: CollabSpace</h1>
			<p role="status" className=" mb-4 text-sm text-muted-foreground">
				{STATUS_TEXT[status]}
			</p>

			<div className=" mb-4">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							className=" w-60"
							variant="secondary"
						>{`Change Language: ${lang.name}`}</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-56">
						<DropdownMenuLabel>Select Language</DropdownMenuLabel>
						<DropdownMenuSeparator />
						<DropdownMenuRadioGroup
							value={lang.name}
							onValueChange={onLangChange}
						>
							{LANGUAGES.map((elem) => (
								<DropdownMenuRadioItem key={elem.val} value={elem.name}>
									{elem.name}
								</DropdownMenuRadioItem>
							))}
						</DropdownMenuRadioGroup>
					</DropdownMenuContent>
				</DropdownMenu>

				<Button disabled={isRunning} onClick={handleCodeRun} className=" ml-4">
					Run
				</Button>
			</div>

			<div className=" mb-4">
				<OutputTerminal output={output} />
			</div>

			<div>
				<h1 className=" text-lg mb-2">Active Members</h1>
				<ul className=" mb-10">
					{members.map(({ id, name, isYou }) => (
						<li key={id} className=" flex items-center mb-2">
							<Avatar>
								<AvatarFallback
									className=" text-black"
									style={{ backgroundColor: memberColor(id) }}
								>
									{Array.from(name)[0].toUpperCase()}
								</AvatarFallback>
							</Avatar>
							<span className=" ml-2">{isYou ? `${name} (you)` : name}</span>
						</li>
					))}
				</ul>

				<Button variant="destructive" asChild>
					<Link href="/">Leave CollabSpace</Link>
				</Button>
			</div>
		</div>
	);
}
