"use client";
import { use, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUserName } from "@/lib/user-name";
import Space from "./Space";

export default function Page({
	params,
}: {
	params: Promise<{ collabId: string }>;
}) {
	const { collabId } = use(params);
	const userName = useUserName();
	const router = useRouter();

	// Someone who opened the space link directly still needs to pick a name.
	useEffect(() => {
		if (userName === null) router.replace(`/collab/join/${collabId}`);
	}, [userName, collabId, router]);

	if (!userName) return null;
	return <Space key={collabId} collabId={collabId} userName={userName} />;
}
