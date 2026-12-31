import { useEffect, useState } from 'react';
import { elapsedTime } from '../../utils/timeAgo.ts';

/** The time since `startedAt`, counting up every second from the first. */
export default function ElapsedTime({ startedAt }: { startedAt: number }) {
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const interval = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(interval);
	}, []);

	if (now - startedAt < 1000) return null;

	return <span className="text-fg-3 tabular-nums">{elapsedTime(startedAt, now)}</span>;
}
