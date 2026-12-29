import { withoutChartPlaces } from './charts.js';
import { withoutOpenMarks } from './citations.js';
import { storedMessage } from './chatMessages.js';

/**
 * What has arrived of the reply being written, with one more piece. Without a
 * piece in between, nothing more is added: the complete reply brings it all.
 */
export function addPiece(live, { replyId, position, kind, text }) {
	if (position === 0) return { replyId, nextPosition: 1, thinking: '', reply: '', [kind]: text };
	if (position !== live?.nextPosition || replyId !== live.replyId) return live;
	return { ...live, nextPosition: position + 1, [kind]: live[kind] + text };
}

/**
 * The reply being written as a message of the chat, with the tools called for
 * it so far: the latest apart, for the chat to show what is going on.
 * `startedAt` is when the assistant began to answer.
 */
export function liveMessage(live, toolCalls, portrait, startedAt) {
	const { thinking = '', reply = '' } = live ?? {};
	const content = withoutOpenMarks(withoutChartPlaces(reply));
	return { ...storedMessage({ id: 'live', role: 'assistant', content, thinking }, portrait), loading: true, startedAt, isBeforeText: reply === '', toolCalls: toolCalls.slice(0, -1), latestToolCall: toolCalls.at(-1) ?? null };
}
