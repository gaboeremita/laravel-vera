/** How long before `now` something happened, in its largest whole unit. */
export function timeAgo(dateString: string, now = Date.now()): string {
	const seconds = Math.floor((now - new Date(dateString).getTime()) / 1000);

	if (seconds < 60) return 'just now';
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
	if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
	return `${Math.floor(seconds / 86400)}d ago`;
}

/** How long something has taken from `startedAt` until `now`, such as 7s or 1m 05s. */
export function elapsedTime(startedAt: number, now: number): string {
	const seconds = Math.floor((now - startedAt) / 1000);

	if (seconds < 60) return `${seconds}s`;
	return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}
