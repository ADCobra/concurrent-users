"use client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { Joining, Member, Role } from "@/lib/collab-session";
import { memberColor } from "@/lib/member-style";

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

const selectStyle = "h-8 rounded-full border border-input bg-card px-2 text-xs font-semibold";

export default function People({
	members,
	myId,
	isHost,
	joining,
	onChange,
}: {
	members: Member[];
	myId: string;
	isHost: boolean;
	joining: Joining;
	onChange: (event: string, payload: unknown) => void;
}) {
	return (
		<div className="flex h-full flex-col justify-between gap-4 overflow-auto px-5 pb-5">
			<ul className="grid gap-3" aria-label="People here now">
				{members.map(({ id, name, role }) => (
					<li key={id} className="flex items-center gap-3">
						<Avatar className="h-9 w-9">
							<AvatarFallback className="text-black" style={{ backgroundColor: memberColor(id) }}>
								{Array.from(name)[0]?.toUpperCase()}
							</AvatarFallback>
						</Avatar>
						<span className="min-w-0 flex-1 truncate">
							{name}
							{id === myId && " (you)"}
						</span>
						{isHost && role !== "host" ? (
							<>
								<select
									aria-label={`What ${name} can do`}
									className={selectStyle}
									value={role}
									onChange={(e) => {
										const next = e.target.value as Role;
										if (
											next !== "host" ||
											window.confirm(`Make ${name} a host? You can't undo this.`)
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
							<span className="text-xs text-muted-foreground">{ROLE_TEXT[role]}</span>
						)}
					</li>
				))}
			</ul>
			{isHost && (
				<label className="flex items-center justify-between border-t pt-4 text-sm">
					New people
					<select
						className={selectStyle}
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
