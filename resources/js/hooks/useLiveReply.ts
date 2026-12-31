import { useMemo, useState } from 'react';
import type { Portrait } from '../types/assistants.ts';
import type { ChatMessage, ToolCall } from '../types/chat.ts';
import { addPiece, liveMessage } from '../utils/liveReply.ts';
import type { LiveReply, ReplyPiece } from '../utils/liveReply.ts';
import useConversationEvent from './useConversationEvent.ts';

/**
 * The reply an assistant is writing in a conversation as a message of the
 * chat, or null while there is nothing of it to show. `toolCalls` are the
 * ones made for it so far, and `startedAt` is when they began to answer.
 */
export default function useLiveReply(
	conversationId: number | string,
	isWriting: boolean,
	startedAt: number | null,
	toolCalls: ToolCall[],
	{ portraitType, poseNames, emotionNames }: Portrait,
): ChatMessage | null {
	const [live, setLive] = useState<LiveReply | null>(null);
	const [wasWriting, setWasWriting] = useState(isWriting);
	if (isWriting !== wasWriting) {
		setWasWriting(isWriting);
		setLive(null);
	}

	useConversationEvent<ReplyPiece>(conversationId, '.reply.streamed', (piece) => setLive((current) => addPiece(current, piece)));

	return useMemo(
		() => (isWriting && (live || toolCalls.length > 0) ? liveMessage(live, toolCalls, { portraitType, poseNames, emotionNames }, startedAt) : null),
		[isWriting, startedAt, live, toolCalls, portraitType, poseNames, emotionNames],
	);
}
