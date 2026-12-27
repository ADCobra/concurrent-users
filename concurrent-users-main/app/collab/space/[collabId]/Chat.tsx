"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/lib/collab-session";
import { cn } from "@/lib/utils";

export default function Chat({
	messages,
	myId,
	onSend,
}: {
	messages: ChatMessage[];
	myId: string;
	onSend: (text: string) => Promise<boolean>;
}) {
	const [text, setText] = useState("");
	const listRef = useRef<HTMLUListElement>(null);

	useEffect(() => {
		listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
	}, [messages]);

	return (
		<div className="flex h-full flex-col">
			<ul ref={listRef} className="min-h-0 flex-1 overflow-auto px-5" aria-label="Messages" aria-live="polite">
				{messages.length === 0 && (
					<li className="text-sm text-muted-foreground">No messages yet.</li>
				)}
				{messages.map(({ at, from, name, text: body }, i) => (
					<li key={i} className={cn("mb-2.5 flex flex-col", from === myId && "items-end")}>
						<span className="px-1 pb-0.5 text-xs text-muted-foreground">
							{from === myId ? "You" : name},{" "}
							{new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
						</span>
						<span
							className={cn(
								"max-w-[85%] whitespace-pre-wrap break-words rounded-xl px-3.5 py-2 text-[15px] leading-snug",
								from === myId ? "rounded-br-sm bg-lilac" : "rounded-bl-sm bg-stone",
							)}
						>
							{body}
						</span>
					</li>
				))}
			</ul>
			<form
				className="flex gap-2 border-t-2 p-3"
				onSubmit={async (e) => {
					e.preventDefault();
					const message = text.trim();
					if (!message) return;
					setText("");
					if (!(await onSend(message))) setText(message);
				}}
			>
				<input
					aria-label="Message"
					placeholder="Write a message"
					maxLength={1_000}
					value={text}
					onChange={(e) => setText(e.target.value)}
					className="field h-10 min-w-0 flex-1 px-3 text-[15px]"
				/>
				<Button type="submit" size="icon" aria-label="Send">
					<ArrowUp className="h-4 w-4" />
				</Button>
			</form>
		</div>
	);
}
