"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BackToStart from "@/components/site/BackToStart";
import EntryLayout from "@/components/site/EntryLayout";
import { checkHostLink } from "@/lib/api";
import { accessKey, writeStored } from "@/lib/browser-storage";

/** Opens a space as its host, with the access that is in the link. */
export default function HostAccess({ collabId }: { collabId: string }) {
	const router = useRouter();
	const [error, setError] = useState("");

	useEffect(() => {
		let stale = false;
		const token = window.location.hash.slice(1);
		checkHostLink(collabId, token).then(
			() => {
				if (stale) return;
				writeStored(accessKey(collabId), token);
				// Replaces this address, so that the link isn't one step back in the browser.
				router.replace(`/collab/space/${collabId}`);
			},
			(e: Error) => !stale && setError(e.message),
		);
		return () => {
			stale = true;
		};
	}, [collabId, router]);

	return (
		<EntryLayout
			title={error ? <>That <em>didn’t work</em></> : <>Welcome <em>back</em></>}
			intro={error || "Opening your space..."}
		>
			{error && <BackToStart />}
		</EntryLayout>
	);
}
