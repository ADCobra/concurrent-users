"use client";
import { useRouter } from "next/navigation";
import EntryLayout from "@/components/site/EntryLayout";
import NameForm from "@/components/site/NameForm";
import { joinSpace } from "@/lib/api";
import { accessKey, readStored, writeStored } from "@/lib/browser-storage";

export default function JoinCollab({ collabId }: { collabId: string }) {
	const router = useRouter();

	async function handleJoin(name: string) {
		const key = accessKey(collabId);
		const { token } = await joinSpace(collabId, name, readStored(key));
		writeStored(key, token);
		router.push(`/collab/space/${collabId}`);
	}

	return (
		<EntryLayout
			title="Join in"
			intro="Someone has invited you to code with them. The host can replay the session later, including the chat."
		>
			<h2 className="display mb-8">What should we call you?</h2>
			<NameForm submitLabel="Join the space" onSubmit={handleJoin} />
		</EntryLayout>
	);
}
