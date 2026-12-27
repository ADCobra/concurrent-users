"use client";
import { useState } from "react";
import { Copy, Lock } from "lucide-react";
import LinkField from "@/components/LinkField";
import { Button } from "@/components/ui/button";
import Dialog from "@/components/ui/dialog";
import { accessKey, useStored } from "@/lib/browser-storage";
import type { Joining } from "@/lib/collab-session";
import { replaceAccess } from "@/lib/host-access";
import { assistantSettings, hostLink, inviteLink } from "@/lib/links";
import { useCopy } from "@/lib/use-copy";

const INVITE_HINT: Record<Joining, string> = {
	editor: "Send this to everyone you want in the space.",
	viewer: "New people can only watch, until a host lets them edit.",
	closed: "New people can't join right now. A host can change that under People.",
};

export default function InviteDialog({
	collabId,
	isHost,
	joining,
	send,
	onClose,
}: {
	collabId: string;
	isHost: boolean;
	joining: Joining;
	/** Resolves to an error code, or null if it worked. */
	send: (event: string, payload: unknown) => Promise<string | null>;
	onClose: () => void;
}) {
	const token = useStored(accessKey(collabId)) ?? "";
	const [note, setNote] = useState("");

	async function handleReplace() {
		if (!window.confirm("Replace your host link? The old one stops working, and so do your other devices until you open the new one on them.")) return;
		setNote("Replacing...");
		const error = await replaceAccess(collabId, send);
		setNote(error ? "That didn't work. Please try again." : "Done. This is your new link.");
	}

	return (
		<Dialog title="Invite people" onClose={onClose}>
			<div className="grid gap-3 overflow-auto px-6 pb-6">
				<LinkField label="Invite link" hint={INVITE_HINT[joining]} link={inviteLink(collabId)} />
				{isHost && (
					<LinkField
						isPrivate
						label="Your host link"
						hint="Keep this one to yourself. It opens this space as you, with your host controls, on any device."
						link={hostLink(collabId, token)}
					>
						<p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
							Did someone else see it?
							<Button size="sm" variant="ghost" className="px-2 underline underline-offset-4" onClick={handleReplace}>
								Replace it
							</Button>
							<span role="status">{note}</span>
						</p>
					</LinkField>
				)}
				{isHost && <AssistantAccess collabId={collabId} token={token} />}
			</div>
		</Dialog>
	);
}

/** Lets the host's own AI assistant write problems here, over the Model Context Protocol. */
function AssistantAccess({ collabId, token }: { collabId: string; token: string }) {
	const { copy, label } = useCopy("Copy the settings");
	const [isShown, setShown] = useState(false);
	const settings = assistantSettings(collabId, token);

	return (
		<details className="panel p-5">
			<summary className="cursor-pointer text-lg font-semibold">
				<Lock className="mr-2 inline h-4 w-4 align-[-1px]" aria-hidden />
				Connect your AI assistant
			</summary>
			<p className="mt-2 leading-snug text-muted-foreground">
				Paste this into the MCP settings of an assistant such as Claude Code or Cursor. It can then
				write problems and tests in this space, and look at the code. It works like your host link, so
				keep it to yourself. Replacing your host link turns it off.
			</p>
			{isShown && (
				<pre tabIndex={0} aria-label="Settings" className="code mt-4 max-h-60 overflow-auto rounded-xl bg-stone p-3 text-xs">
					{settings}
				</pre>
			)}
			<div className="mt-4 flex flex-wrap gap-2">
				<Button size="sm" variant="secondary" onClick={() => copy(settings)}>
					<Copy className="h-4 w-4" aria-hidden />
					<span role="status">{label}</span>
				</Button>
				<Button size="sm" variant="ghost" onClick={() => setShown(!isShown)}>
					{isShown ? "Hide" : "Show"}
				</Button>
			</div>
		</details>
	);
}
