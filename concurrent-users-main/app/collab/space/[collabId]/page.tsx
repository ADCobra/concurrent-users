"use client";
import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { accessKey, useStored } from "@/lib/browser-storage";
import Space from "./Space";

export default function Page({
	params,
}: {
	params: Promise<{ collabId: string }>;
}) {
	const { collabId } = use(params);
	const token = useStored(accessKey(collabId));
	const router = useRouter();

	// Someone who opened the space's own address still needs to join it.
	useEffect(() => {
		if (token === null) router.replace(`/collab/join/${collabId}`);
	}, [token, collabId, router]);

	if (!token) return null;
	return <Space key={collabId} collabId={collabId} token={token} />;
}
