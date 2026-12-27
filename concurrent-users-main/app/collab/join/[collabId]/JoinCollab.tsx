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
			title={<>You’re <em>invited</em></>}
			intro="Someone wants to code with you. The host can replay the session later, including the chat. Voice calls aren't recorded."
		>
			<NameForm submitLabel="Join the space" onSubmit={handleJoin} />
		</EntryLayout>
	);
}
