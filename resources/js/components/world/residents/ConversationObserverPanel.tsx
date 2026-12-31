import { useEffect, useRef } from 'react';
import { useOverheardConversationQuery } from '../../../store/world/residentConversations.ts';
import type { ConversationLine } from '../../../store/world/residentConversations.ts';
import type { SessionIds } from '../../../store/world/sessions.ts';

interface HeardLine {
	id: number | string;
	name: string;
	content: string;
}

interface ConversationObserverPanelProps {
	sessionIds: SessionIds;
	conversationId: number;
	names: string[];
	liveLines: ConversationLine[];
	residentNames: Map<number, string>;
	active: boolean;
	onStop: () => void;
	onClose: () => void;
}

/**
 * Listening in on two residents talking, without taking part: what they said
 * before the user arrived, then each new line as it is spoken.
 */
export default function ConversationObserverPanel({ sessionIds, conversationId, names, liveLines, residentNames, active, onStop, onClose }: ConversationObserverPanelProps) {
	const { currentData: conversation, refetch } = useOverheardConversationQuery({ ...sessionIds, conversationId });
	const scrollRef = useRef<HTMLDivElement>(null);

	// The lines spoken live are gone once the conversation stops, and the server has them by then.
	useEffect(() => {
		void refetch();
	}, [active, refetch]);

	const history: HeardLine[] = (conversation?.messages ?? []).map((message) => ({ id: message.id, name: message.speaker?.name ?? 'Someone', content: message.content }));
	const seen = new Set(history.map((line) => line.id));
	const nameOf = (residentId: number | null) => (residentId === null ? undefined : residentNames.get(residentId)) ?? 'Someone';
	const lines: HeardLine[] = [...history, ...liveLines.filter((line) => !seen.has(line.id) && !String(line.id).startsWith('opening-')).map((line) => ({ id: line.id, name: nameOf(line.residentId), content: line.content }))];

	useEffect(() => {
		if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
	}, [lines.length]);

	return (
		<div className="flex h-full flex-col border border-line-1 bg-bg-0/90 backdrop-blur-sm">
			<header className="flex items-center justify-between gap-3 border-b border-line-1 px-4 py-3">
				<div className="min-w-0">
					<p className="text-fg-3 text-[0.6rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.75)]">{active ? 'LISTENING IN' : 'STOPPED'}</p>
					<p className="truncate text-accent text-sm tracking-[calc(var(--hud-label-tracking)*0.3125)]">{names.join(' & ')}</p>
				</div>
				<div className="flex items-center gap-3">
					{active && <button type="button" onClick={onStop} className="text-danger text-xs hover:text-danger cursor-pointer">STOP</button>}
					<button type="button" onClick={onClose} className="text-fg-3 text-xs hover:text-fg-1 cursor-pointer">CLOSE (L / ESC)</button>
				</div>
			</header>
			<div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 custom-scrollbar">
				{lines.map((line) => (
					<div key={line.id}>
						<p className="text-accent text-[0.65rem] hud-text tracking-[calc(var(--hud-label-tracking)*0.625)]">{line.name.toUpperCase()}&gt;</p>
						<p className="whitespace-pre-wrap text-fg-1 text-sm">{line.content}</p>
					</div>
				))}
			</div>
		</div>
	);
}
