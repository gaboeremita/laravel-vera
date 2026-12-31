import SessionLog from '../sessions/SessionLog.tsx';
import type { LoggedSessions } from '../sessions/SessionLog.tsx';

/** What was recorded with an event. Each kind has details of its own besides the ones named here. */
interface QuestEventPayload {
	[detail: string]: unknown;
	because?: string | null;
	lookups?: { part: string; value: string | number; asks: string }[];
	offerWhenHeld?: boolean;
	unmetParts?: string[];
	met?: boolean;
}

interface QuestEvent {
	id: number;
	questTitle: string;
	run: number;
	beat: string | null;
	type: string;
	payload: QuestEventPayload | null;
	byCreator: boolean;
	createdAt: string;
}

const ENDINGS = ['completed', 'failed', 'abandoned', 'ending_written', 'ending_failed', 'reward_given'];

/** Payload keys shown in words of their own rather than in the summary. */
const WORDED = ['because', 'lookups', 'offerWhenHeld', 'unmetParts'];

function payloadSummary(payload: QuestEventPayload | null) {
	return Object.entries(payload ?? {})
		.filter(([key]) => !WORDED.includes(key))
		.filter(([, value]) => value !== null && value !== '' && !(Array.isArray(value) && value.length === 0))
		.map(([key, value]) => `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`)
		.join(' · ');
}

function EventRow({ entry: event }: { entry: QuestEvent }) {
	const lookups = event.payload?.lookups ?? [];
	const summary = payloadSummary(event.payload);
	const failed = event.type === 'failed' || event.type === 'ending_failed' || (event.type === 'question_judged' && event.payload?.met === false);

	return (
		<div className={`border-l-2 pl-3 py-2 ${failed ? 'border-danger/70' : ENDINGS.includes(event.type) ? 'border-accent' : 'border-line-1'}`}>
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span className={`text-[0.65rem] tracking-[0.1em] ${failed ? 'text-danger' : 'text-accent'}`}>{event.type.replaceAll('_', ' ').toUpperCase()}</span>
				<span className="text-fg-1 text-sm">{event.questTitle}{event.run > 1 ? ` · run ${event.run}` : ''}</span>
				{event.beat && <span className="text-fg-3 text-xs">{event.beat}</span>}
				<span className="ml-auto text-fg-3 text-[0.65rem] tracking-[0.1em]">
					{event.byCreator ? 'CREATOR · ' : ''}{new Date(event.createdAt).toLocaleString()}
				</span>
			</div>
			{event.payload?.because && <p className="text-fg-1 text-xs mt-1 break-words">{event.payload.because}</p>}
			{lookups.length > 0 && (
				<ul className="mt-1 space-y-0.5">
					{lookups.map((lookup, index) => (
						<li key={index} className="text-fg-2 text-xs break-words">
							{lookup.part}: <span className="text-fg-1">{lookup.value}</span>, asks {lookup.asks}
						</li>
					))}
				</ul>
			)}
			{event.payload?.offerWhenHeld === false && (
				<p className="text-danger text-xs mt-1 break-words">Offered while these didn't hold: {event.payload.unmetParts?.join('; ')}</p>
			)}
			{summary && <p className="text-fg-2 text-xs mt-1 break-words">{summary}</p>}
		</div>
	);
}

/** Every quest event of one session, for understanding an ending or debugging a quest. */
export default function QuestEventLog(props: LoggedSessions) {
	return (
		<SessionLog
			label="QUEST LOG"
			routeName="worlds.sessions.quest-events.index"
			emptyMessage="Nothing has happened in this session's quests yet."
			failure="Failed to load the quest log"
			Row={EventRow}
			{...props}
		/>
	);
}
