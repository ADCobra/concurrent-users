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
import { useToast } from "@/components/ui/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { cleanUserName, MIN_NAME_LENGTH, saveUserName } from "@/lib/user-name";
import Link from "next/link";

function CreateCollab() {
	const [userName, setUserName] = React.useState("");
	const [isSubmitting, setSubmitting] = React.useState(false);
	const [isCreated, setCreated] = React.useState(false);
	const [url, setUrl] = React.useState("");
	const [copyBtn, setCopyBtn] = React.useState("Copy Link");
	const [collabId, setCollabId] = React.useState("");

	const { toast } = useToast();

	async function handleCreate() {
		const name = cleanUserName(userName);
		if (!name) {
			toast({
				variant: "destructive",
				title: "Invalid Username.",
				description: `Username should be at least ${MIN_NAME_LENGTH} characters`,
				action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
			});
		} else {
			// disable button
			setSubmitting(true);

			try {
				const result = await fetch(
					`${process.env.NEXT_PUBLIC_API_URI}/collab/createRoom`,
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify({
							name,
						}),
					},
				);

				if (result.ok == true) {
					// set the url and show the success card

					const respJson = await result.json();

					// remember the name for the space page
					saveUserName(name);

					setCollabId(respJson.collabId);
					setUrl(
						`${window.location.origin}/collab/join/${respJson.collabId}`,
					);
					setCreated(true);
				} else {
					toast({
						variant: "destructive",
						title: "Uh oh! Something went wrong.",
						description: "There was a problem with your request.",
						action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
					});
				}
			} catch {
				// show the error toast
				toast({
					variant: "destructive",
					title: "Uh oh! Something went wrong.",
					description: "Check your internet connectivity",
					action: <ToastAction altText="Dismiss">Dismiss</ToastAction>,
				});
			}
			setSubmitting(false);
		}
	}

	return (
		<div>
			<Card className="w-[400px]">
				{!isCreated && (
					<div>
						<CardHeader>
							<CardTitle>Create Collab-Space</CardTitle>
							<CardDescription>
								Create a new CollabSpace with Editor in one-click.
							</CardDescription>
						</CardHeader>

						<CardContent>
							<div className="grid w-full items-center gap-4">
								<div className="flex flex-col space-y-1.5">
									<Label htmlFor="name">
										Your Name (Host) ( Visible to Other Members )
									</Label>
									<Input
										id="name"
										placeholder="Your Name"
										value={userName}
										onChange={(e) => setUserName(e.target.value)}
									/>
								</div>
							</div>
						</CardContent>
						<CardFooter className="flex justify-between">
							<Button variant="outline" asChild>
								<Link href="/">Cancel</Link>
							</Button>
							<Button
								disabled={isSubmitting}
								type="submit"
								onClick={handleCreate}
							>
								Create Space
							</Button>
						</CardFooter>
					</div>
				)}

				{isCreated && (
					<div>
						<CardHeader>
							<CardTitle>Collab-Space Created 🚀</CardTitle>
							<CardDescription>
								Share This Link With Your Members. Then Go To The Space By
								Clicking Button
							</CardDescription>
						</CardHeader>
						<CardContent>
							<div className="grid w-full items-center gap-4">
								<div className="flex flex-col space-y-1.5">
									<Label htmlFor="url">Collab-Space Link</Label>
									<Input
										id="url"
										type="text"
										readOnly={true}
										spellCheck={false}
										autoCorrect="off"
										value={url}
									/>
									<Button
										onClick={async () => {
											try {
												await navigator.clipboard.writeText(url);
												setCopyBtn("Link Copied");
											} catch {
												setCopyBtn("Couldn't copy. Select the link above");
											}
										}}
										variant="outline"
									>
										{copyBtn}
									</Button>
								</div>
							</div>
						</CardContent>
						<CardFooter className="flex justify-between">
							<Button variant="outline" asChild>
								<Link href="/">Cancel</Link>
							</Button>
							<Button asChild>
								<Link href={`/collab/space/${collabId}`}>
									Go To Collab-Space &gt;
								</Link>
							</Button>
						</CardFooter>
					</div>
				)}
			</Card>
		</div>
	);
}

export default CreateCollab;
