"use client";
import { MicOff, Phone } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { CallPeer, Joining, Member, Role } from "@/lib/collab-session";
import { memberColors } from "@/lib/member-style";
import type { VoiceControls } from "@/lib/use-voice-call";
import { cn } from "@/lib/utils";

const ROLE_TEXT: Record<Role, string> = {
	host: "Host",
	editor: "Can edit",
	viewer: "View only",
};
const JOINING_TEXT: Record<Joining, string> = {
	editor: "can edit",
	viewer: "can only view",
	closed: "can't join",
};

export default function People({
	members,
	call,
	voice,
	myId,
	isHost,
	canAssist,
	joining,
	onChange,
}: {
	members: Member[];
	call: CallPeer[];
	voice: VoiceControls;
	myId: string;
	isHost: boolean;
	canAssist: boolean;
	joining: Joining;
	onChange: (event: string, payload: unknown) => void;
}) {
	const colors = memberColors(members);
	return (
		<div className="flex h-full flex-col justify-between gap-4 overflow-auto px-5 pb-5">
			<ul className="grid gap-3" aria-label="People here now">
				{members.map(({ id, name, role }) => {
					const peer = call.find(({ member }) => member === id);
					const isMe = id === myId;
					const isSpeaking =
						peer && (voice.speaking.includes(peer.id) || (isMe && voice.speaking.includes("me")));
					return (
						<li key={id} className="flex items-center gap-3">
							<Avatar
								className={cn(
									"h-9 w-9 border-2 border-ink transition-shadow",
									isSpeaking && "shadow-[0_0_0_3px_#7bd88f]",
								)}
							>
								<AvatarFallback className="font-semibold" style={{ backgroundColor: colors.get(id) }}>
									{Array.from(name)[0]?.toUpperCase()}
								</AvatarFallback>
							</Avatar>
							<span className="min-w-0 flex-1">
								<span className="flex items-center gap-1.5">
									<span className="truncate font-medium">
										{name}
										{isMe && " (you)"}
									</span>
									{peer &&
										(peer.muted ? (
											<MicOff className="h-3.5 w-3.5 shrink-0" aria-label="In the call, muted" />
										) : (
											<Phone className="h-3.5 w-3.5 shrink-0" aria-label="In the call" />
										))}
								</span>
								{peer && voice.unreachable.includes(peer.id) && (
									<span className="block text-xs leading-tight text-destructive">
										No sound. One of your networks is blocking the call.
									</span>
								)}
							</span>
							{isHost && role !== "host" ? (
								<>
									<select
										aria-label={`What ${name} can do`}
										className="select"
										value={role}
										onChange={(e) => {
											const next = e.target.value as Role;
											if (
												next !== "host" ||
												window.confirm(
													`Make ${name} a host? They'll see your notes and the hidden tests, and you can't undo this.`,
												)
											) {
												onChange("set-role", { id, role: next });
											}
										}}
									>
										<option value="editor">Can edit</option>
										<option value="viewer">View only</option>
										<option value="host">Make host</option>
									</select>
									<Button
										size="sm"
										variant="ghost"
										className="-ml-2 px-2"
										onClick={() => {
											if (
												window.confirm(
													`Remove ${name}? This also stops new people from joining, so they can't come back through the link. You can allow it again below.`,
												)
											) {
												onChange("remove", { id });
											}
										}}
									>
										Remove
									</Button>
								</>
							) : (
								<span className="text-sm text-muted-foreground">{ROLE_TEXT[role]}</span>
							)}
						</li>
					);
				})}
			</ul>
			{!isHost && canAssist && (
				<p className="border-t-2 pt-4 text-sm leading-snug text-muted-foreground">
					Hosts can ask an AI model about the code and the test results. It doesn&apos;t get names or
					the chat.
				</p>
			)}
			{isHost && (
				<label className="flex items-center justify-between border-t-2 pt-4 text-sm font-medium">
					New people
					<select
						className="select"
						value={joining}
						onChange={(e) => onChange("set-joining", { joining: e.target.value })}
					>
						{Object.entries(JOINING_TEXT).map(([value, text]) => (
							<option key={value} value={value}>{text}</option>
						))}
					</select>
				</label>
			)}
		</div>
	);
}
