import { useEffect, useEffectEvent } from 'react';
import echo from '../echo.js';

/** Calls `onEvent` with what the server broadcasts under the name in a conversation. */
export default function useConversationEvent(conversationId, eventName, onEvent) {
	const handleEvent = useEffectEvent(onEvent);

	useEffect(() => {
		if (!conversationId) return;

		const channel = echo.private(`conversation.${conversationId}`);
		const listener = (data) => handleEvent(data);
		channel.listen(eventName, listener);

		// Only this listener is removed: echo.leave() would also unsubscribe the other
		// hooks listening on the same conversation channel, such as useAvatarBackground.
		return () => {
			channel.stopListening(eventName, listener);
		};
	}, [conversationId, eventName]);
}
