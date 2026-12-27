"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import EntryLayout from "@/components/site/EntryLayout";
import { Button } from "@/components/ui/button";
import { getPlayback } from "@/lib/api";
import { accessKey, useStored } from "@/lib/browser-storage";
import { buildTimeline, type Step } from "@/lib/playback";
import Player from "./Player";

export default function Page({
	params,
}: {
	params: Promise<{ collabId: string }>;
}) {
	const { collabId } = use(params);
	const token = useStored(accessKey(collabId));
	const [steps, setSteps] = useState<Step[] | null>(null);
	const [error, setError] = useState("");

	useEffect(() => {
		if (token === undefined) return;
		let stale = false;
		getPlayback(collabId, token ?? "").then(
			({ events }) => !stale && setSteps(buildTimeline(events)),
			(e: Error) => !stale && setError(e.message),
		);
		return () => {
			stale = true;
		};
	}, [collabId, token]);

	if (steps?.length) return <Player collabId={collabId} steps={steps} />;
	return (
		<EntryLayout
			title={<>The <em>replay</em></>}
			intro={error || (steps ? "Nothing has happened in this space yet." : "Loading...")}
		>
			{(error || steps) && (
				<div className="text-center">
					<Button size="lg" asChild>
						<Link href={`/collab/space/${collabId}`}>Go to the space</Link>
					</Button>
				</div>
			)}
		</EntryLayout>
	);
}
