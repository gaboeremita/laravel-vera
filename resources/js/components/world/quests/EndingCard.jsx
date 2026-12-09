import { useEffect, useState } from 'react';
import { isTypingTarget } from '../navigation/keyboardFocus.js';
import { totalScore } from '../../../utils/world/endingScore.js';
import { rewardSummary } from '../../../utils/world/questReward.js';

function Scores({ scores }) {
	return (
		<div className="hud-enter-fade mt-4 grid w-full grid-cols-1 gap-2 text-left">
			{scores.map((score) => (
				<div key={score.dimension} className="border border-line-1 px-3 py-2">
					<div className="flex items-center justify-between gap-3">
						<span className="world-hud-label">{score.dimension.toUpperCase()}</span>
						<span className="world-hud-glow font-display text-lg tabular-nums">{score.score}<span className="text-fg-3 text-xs">/10</span></span>
					</div>
					<div className="mt-1 h-0.5 w-full bg-line-1"><div className="h-full bg-accent hud-glow-sm" style={{ width: `${score.score * 10}%` }} /></div>
					<p className="mt-1.5 text-fg-2 text-xs leading-relaxed">{score.reason}</p>
				</div>
			))}
		</div>
	);
}

/**
 * How a quest or campaign ended: its title, tier and epilogue, with each
 * score and its reason behind the details toggle. When the ending couldn't
 * be written, it offers to write it again.
 */
export default function EndingCard({ ending, reward, onRetry, onClose }) {
	const [showDetails, setShowDetails] = useState(false);
	const written = ending.endingStatus === 'written' && ending.ending;
	const total = written ? totalScore(ending.ending.scores) : null;

	useEffect(() => {
		const keyDown = (event) => {
			if (isTypingTarget(event.target) || event.code === 'KeyP') return;
			event.stopImmediatePropagation();
			if (event.code === 'Escape' && !event.repeat) onClose();
		};
		window.addEventListener('keydown', keyDown, true);
		return () => window.removeEventListener('keydown', keyDown, true);
	}, [onClose]);

	return (
		<div className="world-pause-backdrop hud-enter-fade absolute inset-0 z-40 flex items-center justify-center p-8" onClick={onClose}>
			<div className="relative flex max-h-[86%] w-[min(40rem,94%)] flex-col items-center overflow-y-auto custom-scrollbar px-6 py-8 text-center" onClick={(event) => event.stopPropagation()}>
				<span className="world-hud-key absolute right-2 top-2">ESC</span>
				<div className="world-hud-label hud-enter-fade flex items-center gap-3">
					<span className="h-px w-10 bg-gradient-to-r from-transparent to-accent" />
					<span>{ending.title.toUpperCase()}</span>
					<span className="h-px w-10 bg-gradient-to-l from-transparent to-accent" />
				</div>

				{written ? (
					<>
						<h2 className="hud-enter-wipe world-hud-glow mt-4 font-display text-3xl font-semibold uppercase" style={{ letterSpacing: '0.12em' }}>{ending.ending.title}</h2>
						{ending.ending.tier && <span className="hud-enter-rise mt-3 border border-accent/50 bg-accent/10 px-3 py-1 text-accent text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1.125)]" style={{ animationDelay: '120ms' }}>{ending.ending.tier.toUpperCase()}</span>}
						{total !== null && (
							<div className="hud-enter-rise mt-3 flex flex-col items-center gap-1" style={{ animationDelay: '160ms' }}>
								<span className="flex items-baseline gap-2">
									<span className="world-hud-label">SCORE</span>
									<span className="world-hud-glow font-display text-2xl tabular-nums">{total}<span className="text-fg-3 text-xs">/10</span></span>
								</span>
								<span className="flex flex-wrap justify-center gap-x-3 text-fg-3 text-[0.65rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">
									{ending.ending.scores.map((score) => <span key={score.dimension}>{score.dimension.toUpperCase()} <span className="tabular-nums text-fg-2">{score.score}</span></span>)}
								</span>
							</div>
						)}
						<span className="hud-enter-rule mt-5 hud-rule hud-rule-center w-80 origin-center hud-glow-lg" />
						<div className="hud-enter-rise mt-5 space-y-3 text-left text-fg-1 text-sm leading-relaxed" style={{ animationDelay: '200ms' }}>
							{ending.ending.epilogue.split(/\n\s*\n/).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
						</div>
						{reward && (
							<div className="hud-enter-rise mt-5 w-full border border-accent/40 bg-accent/5 px-4 py-3 text-left" style={{ animationDelay: '230ms' }}>
								<span className="world-hud-label text-accent">REWARD</span>
								{rewardSummary(reward) && <p className="mt-1 text-fg-1 text-sm">{rewardSummary(reward)}</p>}
								{reward.line && <p className="mt-1 text-fg-2 text-xs leading-relaxed">{reward.line}</p>}
							</div>
						)}
						{ending.ending.scores.length > 0 && (
							<button type="button" onClick={() => setShowDetails((current) => !current)} aria-expanded={showDetails} className="world-hud-panel hud-enter-rise mt-6 flex items-center gap-2 px-4 py-1.5 text-fg-2 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-accent cursor-pointer" style={{ animationDelay: '260ms' }}>
								<span className={`text-[0.55rem] transition-transform ${showDetails ? 'rotate-90' : ''}`}>▶</span>
								DETAILS
							</button>
						)}
						{showDetails && <Scores scores={ending.ending.scores} />}
					</>
				) : (
					<>
						<p className="hud-enter-rise mt-5 text-danger text-[0.75rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)]">THE ENDING COULDN'T BE WRITTEN</p>
						{onRetry && (
							<button type="button" onClick={onRetry} className="world-hud-panel hud-enter-rise mt-5 px-5 py-2 text-fg-1 text-[0.7rem] hud-text tracking-[calc(var(--hud-label-tracking)*1)] hover:text-accent cursor-pointer" style={{ animationDelay: '120ms' }}>
								WRITE IT AGAIN
							</button>
						)}
					</>
				)}
			</div>
		</div>
	);
}
