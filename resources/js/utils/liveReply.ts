import type { Portrait } from '../types/assistants.ts';
import type { ChatMessage, ToolCall } from '../types/chat.ts';
import { withoutChartPlaces } from './charts.ts';
import { withoutOpenMarks } from './citations.ts';
import { storedMessage } from './chatMessages.ts';

/** A piece of a reply, as the server broadcasts it. */
export interface ReplyPiece {
	replyId: string;
	position: number;
	kind: 'thinking' | 'reply';
	text: string;
}

export interface LiveReply {
	replyId: string;
	nextPosition: number;
	thinking: string;
	reply: string;
}

/**
 * What has arrived of the reply being written, with one more piece. Without a
 * piece in between, nothing more is added: the complete reply brings it all.
 */
export function addPiece(live: LiveReply | null, { replyId, position, kind, text }: ReplyPiece): LiveReply | null {
	if (position === 0) return { replyId, nextPosition: 1, thinking: '', reply: '', [kind]: text };
	if (!live || position !== live.nextPosition || replyId !== live.replyId) return live;
	return { ...live, nextPosition: position + 1, [kind]: live[kind] + text };
}

/**
 * The reply being written as a message of the chat, with the tools called for
 * it so far: the latest apart, for the chat to show what is going on.
 * `startedAt` is when the assistant began to answer.
 */
export function liveMessage(live: LiveReply | null, toolCalls: ToolCall[], portrait: Portrait, startedAt?: number | null): ChatMessage {
	const { thinking = '', reply = '' } = live ?? {};
	const content = withoutOpenMarks(withoutChartPlaces(reply));
	return { ...storedMessage({ id: 'live', role: 'assistant', content, thinking }, portrait), loading: true, startedAt, isBeforeText: reply === '', toolCalls: toolCalls.slice(0, -1), latestToolCall: toolCalls.at(-1) ?? null };
}
