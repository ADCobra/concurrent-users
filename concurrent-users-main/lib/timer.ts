export type Timer = { endsAt: number | null; remainingMs: number | null };

export function timeLeft(timer: Timer, now: number) {
	return Math.max(0, timer.endsAt ? timer.endsAt - now : (timer.remainingMs ?? 0));
}

/** 65000 becomes "1:05", and 3665000 becomes "1:01:05". */
export function formatDuration(ms: number) {
	const total = Math.ceil(ms / 1000);
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	const seconds = String(total % 60).padStart(2, "0");
	return hours
		? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
		: `${minutes}:${seconds}`;
}
