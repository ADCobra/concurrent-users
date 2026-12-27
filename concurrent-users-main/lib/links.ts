export const inviteLink = (collabId: string) =>
	`${window.location.origin}/collab/join/${collabId}`;

/** What to paste into an AI assistant's settings, so that it can work in this space. */
export const assistantSettings = (collabId: string, token: string) =>
	JSON.stringify(
		{
			mcpServers: {
				concusers: {
					type: "http",
					url: `${process.env.NEXT_PUBLIC_API_URI}/mcp`,
					headers: { Authorization: `Bearer ${collabId}.${token}` },
				},
			},
		},
		null,
		2,
	);

/** Gives whoever opens it the host's access. Browsers don't send what comes after # to any server. */
export const hostLink = (collabId: string, token: string) =>
	`${window.location.origin}/collab/host/${collabId}#${token}`;
