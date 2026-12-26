"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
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
		<main className="flex min-h-screen flex-col items-start justify-center gap-8 p-6 md:p-16">
			<h1 className="display max-w-2xl">
				{error || (steps ? "Nothing has happened in this space yet." : "Loading the replay...")}
			</h1>
			{(error || steps) && (
				<Button size="lg" asChild>
					<Link href={`/collab/space/${collabId}`}>Go to the space</Link>
				</Button>
			)}
		</main>
	);
}
