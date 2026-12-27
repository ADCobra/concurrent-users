"use client";
import { useState } from "react";
import Link from "next/link";
import LinkField from "@/components/LinkField";
import EntryLayout from "@/components/site/EntryLayout";
import NameForm from "@/components/site/NameForm";
import { Button } from "@/components/ui/button";
import { createSpace } from "@/lib/api";
import { accessKey, writeStored } from "@/lib/browser-storage";
import { hostLink, inviteLink } from "@/lib/links";

export default function CreateCollab() {
	const [space, setSpace] = useState<{ collabId: string; token: string } | null>(null);

	async function handleCreate(name: string) {
		const created = await createSpace(name);
		writeStored(accessKey(created.collabId), created.token);
		setSpace(created);
	}

	if (!space) {
		return (
			<EntryLayout
				title={<>Start a <em>new space</em></>}
				intro="You'll be the host. Anyone you send the link to can join, and you decide what they can do."
			>
				<NameForm submitLabel="Create space" onSubmit={handleCreate} />
			</EntryLayout>
		);
	}

	return (
		<EntryLayout
			title={<>Your space <em>is ready</em></>}
			intro="Two links: one to send, and one to keep."
		>
			<div className="grid gap-3">
				<LinkField
					label="Invite link"
					hint="Send this to everyone you want in the space."
					link={inviteLink(space.collabId)}
				/>
				<LinkField
					isPrivate
					label="Your host link"
					hint="Keep this one to yourself. It brings your host controls to another device, or back to this one if you clear your browser."
					link={hostLink(space.collabId, space.token)}
				/>
				<Button size="lg" asChild className="mt-3">
					<Link href={`/collab/space/${space.collabId}`}>Go to the space</Link>
				</Button>
			</div>
		</EntryLayout>
	);
}
