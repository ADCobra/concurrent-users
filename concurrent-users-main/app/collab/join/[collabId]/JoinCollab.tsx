"use client";
import * as React from "react";

import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/components/ui/use-toast";
import { cleanUserName, MIN_NAME_LENGTH, saveUserName } from "@/lib/user-name";
import Link from "next/link";

export default function JoinCollab({ collabId }: { collabId: string }) {
	const [userName, setUserName] = React.useState("");
	const [hasJoined, setJoined] = React.useState(false);

	const [isSubmitting, setSubmitting] = React.useState(false);

	const { toast } = useToast();

	async function handleJoin() {
		const name = cleanUserName(userName);
		if (!name) {
			toast({
				variant: "destructive",
				title: "Invalid Username.",
				description: `Username should be at least ${MIN_NAME_LENGTH} characters`,
				action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
			});
			return;
		}
		setSubmitting(true);
		try {
			const resp = await fetch(
				`${process.env.NEXT_PUBLIC_API_URI}/collab/joinRoom`,
				{
					method: "POST",
					headers: {
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						name,
						collabId,
					}),
				},
			);

			if (resp.ok == false) {
				// show error toast
				toast({
					variant: "destructive",
					title: "Uh oh! Something went wrong.",
					description:
						resp.status == 404
							? "This Collab-Space doesn't exist or has expired"
							: "There was a problem with your request.",
					action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
				});
			} else if (resp.ok == true) {
				// remember the name for the space page
				saveUserName(name);

				// disable all inputs once joined

				// set joined state
				setJoined(true);

				// show success toast of joining
				toast({
					title: "You Have Joined the Collab-Space.",
					description:
						"You can now go the Collab-Space by Clicking the Go to Collab-Space Button",
					action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
				});
			}
		} catch {
			// show a error toast

			toast({
				variant: "destructive",
				title: "Uh oh! Something went wrong.",
				description: "Check your internet connectivity",
				action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
			});
		}
		setSubmitting(false);
	}

	return (
		<div className=" flex justify-center mt-40">
			<Card className="w-[400px]">
				<CardHeader>
					<CardTitle>Join Collab-Space </CardTitle>
					<CardDescription>
						You are invited to join this CollabSpace
					</CardDescription>
				</CardHeader>

				<CardContent>
					<div className="grid w-full items-center gap-4">
						<div className="flex flex-col space-y-1.5">
							<Label htmlFor="url">Collab-Space Link</Label>
							<Input
								id="url"
								type="text"
								spellCheck={false}
								autoCorrect="off"
								readOnly={true}
								value={collabId}
							/>
							<Label htmlFor="name">
								Your Name ( Visible to Other Members )
							</Label>
							<Input
								id="name"
								placeholder="Your Name"
								value={userName}
								disabled={hasJoined}
								onChange={(e) => setUserName(e.target.value)}
							/>
						</div>
					</div>
				</CardContent>
				<CardFooter className="flex justify-between">
					<Button variant="outline" asChild>
						<Link href="/">Cancel</Link>
					</Button>
					{!hasJoined && (
						<Button disabled={isSubmitting} onClick={handleJoin}>
							Join Now &gt;
						</Button>
					)}

					{hasJoined && (
						<Button asChild>
							<Link href={`/collab/space/${collabId}`}>
								Go to Collab-Space &gt;
							</Link>
						</Button>
					)}
				</CardFooter>
			</Card>
		</div>
	);
}
