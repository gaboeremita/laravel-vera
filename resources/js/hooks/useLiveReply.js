import { useMemo, useState } from 'react';
import { addPiece, liveMessage } from '../utils/liveReply.js';
import useConversationEvent from './useConversationEvent.js';

/**
 * The reply an assistant is writing in a conversation as a message of the
 * chat, or null while there is nothing of it to show. `toolCalls` are the
 * ones made for it so far, and `startedAt` is when they began to answer.
 */
export default function useLiveReply(conversationId, isWriting, startedAt, toolCalls, { portraitType, poseNames, emotionNames }) {
	const [live, setLive] = useState(null);
	const [wasWriting, setWasWriting] = useState(isWriting);
	if (isWriting !== wasWriting) {
		setWasWriting(isWriting);
		setLive(null);
	}

	useConversationEvent(conversationId, '.reply.streamed', (piece) => setLive((current) => addPiece(current, piece)));

	return useMemo(
		() => (isWriting && (live || toolCalls.length > 0) ? liveMessage(live, toolCalls, { portraitType, poseNames, emotionNames }, startedAt) : null),
		[isWriting, startedAt, live, toolCalls, portraitType, poseNames, emotionNames],
	);
}
