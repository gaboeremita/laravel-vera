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
 * it so far. The assistant is thinking until its text starts.
 */
export function liveMessage(live, toolCalls, portrait) {
	const { thinking = '', reply = '' } = live ?? {};
	const content = withoutOpenMarks(withoutChartPlaces(reply));
	return { ...storedMessage({ id: 'live', role: 'assistant', content, thinking, tool_calls: toolCalls }, portrait), loading: reply === '' };
}
