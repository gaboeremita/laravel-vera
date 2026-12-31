import { useState } from 'react';
import { KEY_PRIORITY } from '../navigation/worldKeys.ts';
import { useModalKeys } from '../../../hooks/world/useWorldKeys.ts';

interface PauseOverlayProps {
	paused: boolean;
	onResume: () => void;
	onExit: () => void;
}

/**
 * The frozen world behind a dimmed, themed PAUSED title. It stays mounted
 * while it dissolves away on resume.
 */
export default function PauseOverlay({ paused, onResume, onExit }: PauseOverlayProps) {
	const [shown, setShown] = useState(paused);
	useModalKeys({}, { priority: KEY_PRIORITY.page, enabled: paused });
	if (paused && !shown) setShown(true);
	if (!shown) return null;
	const leaving = !paused;

	return (
		<div
			className={`world-pause-backdrop absolute inset-0 z-40 flex items-center justify-center ${leaving ? 'hud-exit-pause' : 'hud-enter-fade'}`}
			onAnimationEnd={(event) => { if (leaving && event.target === event.currentTarget) setShown(false); }}
		>
			<div className="flex flex-col items-center text-center">
				<div className="world-hud-label hud-enter-fade flex items-center gap-3">
					<span className="h-px w-10 bg-gradient-to-r from-transparent to-accent" />
					<span>WORLD</span>
					<span className="h-px w-10 bg-gradient-to-l from-transparent to-accent" />
				</div>
				<h2 className="world-pause-title hud-enter-wipe world-hud-glow mt-3 font-display text-6xl font-semibold uppercase">
					Paused
				</h2>
				<span className="hud-enter-rule mt-4 hud-rule hud-rule-center w-80 origin-center hud-glow-lg" />
				<p className="world-pause-hint hud-enter-rise mt-4 flex items-center gap-2" style={{ animationDelay: '200ms' }}>
					<span className="world-hud-key">P</span>
					<span>to resume</span>
				</p>
				<div className="hud-enter-rise mt-8 flex items-center gap-3" style={{ animationDelay: '300ms' }}>
					<button type="button" onClick={onResume} className="world-hud-panel hud-primary relative px-5 py-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-accent cursor-pointer">RESUME</button>
					<button type="button" onClick={onExit} className="world-hud-panel relative px-5 py-2 text-fg-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-fg-1 cursor-pointer">EXIT WORLD</button>
				</div>
			</div>
		</div>
	);
}
