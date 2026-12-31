import { useEffect, useEffectEvent } from 'react';
import echo from '../echo.ts';

/** How many listeners each channel has, so that it's left with the last one. */
const listenerCounts = new Map<string, number>();

/** Calls `onEvent` with what the server broadcasts under the name in a conversation. */
export default function useConversationEvent<Data>(conversationId: number | string | null | undefined, eventName: string, onEvent: (data: Data) => void): void {
	const handleEvent = useEffectEvent(onEvent);

	useEffect(() => {
		if (!conversationId) return;

		const channelName = `conversation.${conversationId}`;
		const channel = echo.private(channelName);
		const listener = (data: Data) => handleEvent(data);
		channel.listen(eventName, listener);
		listenerCounts.set(channelName, (listenerCounts.get(channelName) ?? 0) + 1);

		return () => {
			channel.stopListening(eventName, listener);
			const remaining = (listenerCounts.get(channelName) ?? 1) - 1;
			listenerCounts.set(channelName, remaining);
			if (remaining > 0) return;
			listenerCounts.delete(channelName);
			echo.leave(channelName);
		};
	}, [conversationId, eventName]);
}
