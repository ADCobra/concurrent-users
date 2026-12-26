"use client";
import { useState } from "react";
import Link from "next/link";
import EntryLayout from "@/components/site/EntryLayout";
import NameForm from "@/components/site/NameForm";
import RollText from "@/components/site/RollText";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createSpace } from "@/lib/api";
import { accessKey, writeStored } from "@/lib/browser-storage";
import { useCopy } from "@/lib/use-copy";

export default function CreateCollab() {
	const [collabId, setCollabId] = useState<string | null>(null);
	const { copy, label } = useCopy("Copy link");
	const link = collabId ? `${window.location.origin}/collab/join/${collabId}` : "";

	async function handleCreate(name: string) {
		const { collabId: id, token } = await createSpace(name);
		writeStored(accessKey(id), token);
		setCollabId(id);
	}

	return (
		<EntryLayout
			title="New space"
			intro="You'll be the host. Anyone you send the link to can join, and you decide what they can do."
		>
			{!collabId ? (
				<>
					<h2 className="display mb-8">What should we call you?</h2>
					<NameForm submitLabel="Create space" onSubmit={handleCreate} />
				</>
			) : (
				<>
					<h2 className="display mb-3">Your space is ready</h2>
					<p className="mb-8 leading-snug text-muted-foreground">
						Send this link to everyone you want in it.
					</p>
					<Label htmlFor="url" className="mb-2 block">Invite link</Label>
					<Input
						id="url"
						readOnly
						value={link}
						onFocus={(e) => e.target.select()}
					/>
					<div className="mt-3 grid gap-3">
						<Button size="lg" variant="secondary" onClick={() => copy(link)}>
							{label}
						</Button>
						<Button size="lg" asChild>
							<Link href={`/collab/space/${collabId}`}>
								<RollText>Go to the space</RollText>
							</Link>
						</Button>
					</div>
				</>
			)}
		</EntryLayout>
	);
}
