import { useEffect, useEffectEvent } from 'react';
import echo from '../echo.ts';

/** Calls `onEvent` with what the server broadcasts under the name in a conversation. */
export default function useConversationEvent<Data>(conversationId: number | string | null | undefined, eventName: string, onEvent: (data: Data) => void): void {
	const handleEvent = useEffectEvent(onEvent);

	useEffect(() => {
		if (!conversationId) return;

		const channel = echo.private(`conversation.${conversationId}`);
		const listener = (data: Data) => handleEvent(data);
		channel.listen(eventName, listener);

		// Only this listener is removed: echo.leave() would also unsubscribe the other
		// hooks listening on the same conversation channel, such as useAvatarBackground.
		return () => {
			channel.stopListening(eventName, listener);
		};
	}, [conversationId, eventName]);
}
