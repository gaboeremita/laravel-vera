import { useEffect, useState } from 'react';
import type { HudEntry } from '../../../hooks/world/usePlayerActivities.ts';

const HOLD_MS = { line: 4000, notice: 3000 };

interface EntryProps {
	entry: HudEntry;
	onExpire: (id: string) => void;
}

function Entry({ entry, onExpire }: EntryProps) {
	const [leaving, setLeaving] = useState(false);

	useEffect(() => {
		const timer = setTimeout(() => setLeaving(true), HOLD_MS[entry.kind]);
		return () => clearTimeout(timer);
	}, [entry.kind]);

	const notice = entry.kind === 'notice';
	return (
		<div
			className={`${leaving ? 'hud-exit-fade' : 'hud-enter-rise'} ${notice ? 'world-hud-panel border-warning/50 px-4 py-1.5' : ''}`}
			onAnimationEnd={(event) => { if (leaving && event.target === event.currentTarget) onExpire(entry.id); }}
		>
			{notice ? (
				<span className="text-warning text-[0.68rem] uppercase hud-text tracking-[calc(var(--hud-label-tracking)*0.875)]">{entry.text}</span>
			) : (
				<span className="hud-enter-type world-hud-glow inline-block text-base italic tracking-[calc(var(--hud-label-tracking)*0.125)]">{entry.text}</span>
			)}
		</div>
	);
}

interface ActionLineProps {
	entries: HudEntry[];
	onExpire: (id: string) => void;
}

/** Action lines and short notices, stacked at the bottom centre; each leaves on its own. */
export default function ActionLine({ entries, onExpire }: ActionLineProps) {
	return (
		<div className="pointer-events-none flex flex-col items-center gap-2 text-center">
			{entries.map((entry) => <Entry key={entry.id} entry={entry} onExpire={onExpire} />)}
		</div>
	);
}
