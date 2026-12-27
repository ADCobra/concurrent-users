export const inviteLink = (collabId: string) =>
	`${window.location.origin}/collab/join/${collabId}`;

/** Gives whoever opens it the host's access. Browsers don't send what comes after # to any server. */
export const hostLink = (collabId: string, token: string) =>
	`${window.location.origin}/collab/host/${collabId}#${token}`;
