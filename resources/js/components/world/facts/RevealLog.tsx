import { useRevealAttemptsQuery } from '../../../store/world/sessionLogs.ts';
import type { RevealAttempt } from '../../../store/world/sessionLogs.ts';
import type { SessionIds } from '../../../store/world/sessions.ts';
import LogEntries from '../sessions/LogEntries.tsx';
import SessionLog from '../sessions/SessionLog.tsx';
import type { LoggedSessions } from '../sessions/SessionLog.tsx';

const SOURCE_LABELS: Record<string, string> = { in_character: 'IN CHARACTER', ooc_turn: 'OOC TURN', creator: 'CREATOR', item: 'ITEM', activity: 'ACTIVITY' };

function AttemptRow({ entry: attempt }: { entry: RevealAttempt }) {
	return (
		<div className={`border-l-2 pl-3 py-2 ${attempt.approved ? 'border-success' : 'border-danger/70'}`}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span className={`text-[0.65rem] tracking-[0.1em] ${attempt.approved ? 'text-success' : 'text-danger'}`}>{attempt.approved ? 'APPROVED' : 'REJECTED'}</span>
				<span className="text-fg-1 text-sm">{attempt.factTopic}</span>
				<span className="text-fg-3 text-xs">{attempt.holderName}</span>
				<span className="ml-auto text-fg-3 text-[0.65rem] tracking-[0.1em]">
					{SOURCE_LABELS[attempt.source] ?? attempt.source.toUpperCase()}{attempt.reviewed ? ' · REVIEWED' : ''} · {new Date(attempt.createdAt).toLocaleString()}
				</span>
			</div>
			{attempt.reason && <p className="text-fg-2 text-xs mt-1"><span className="text-fg-3">Reason:</span> {attempt.reason}</p>}
			{attempt.verdict && <p className="text-fg-2 text-xs mt-0.5"><span className="text-fg-3">Verdict:</span> {attempt.verdict}</p>}
		</div>
	);
}

function RevealAttempts(ids: SessionIds) {
	const { currentData: attempts, isLoading } = useRevealAttemptsQuery(ids);

	return <LogEntries entries={attempts} isLoading={isLoading} emptyMessage="No one has tried to reveal anything in this session yet." Row={AttemptRow} />;
}

/** Every attempt to make a fact known in one session: its reason, the review's verdict and the outcome. */
export default function RevealLog(props: LoggedSessions) {
	return <SessionLog label="REVEAL LOG" Entries={RevealAttempts} {...props} />;
}
