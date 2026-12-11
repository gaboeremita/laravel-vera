import { useEffect, useState } from 'react';

const LISTEN_DISTANCE = 12;
const CHECK_EVERY_MS = 500;

/** The residents' conversation the user is listening in on, and the nearest one close enough to listen to. */
export default function useOverhearing({ live, conversations, isChatting }) {
	const { playerState, residentPositions } = live;
	const [nearby, setNearby] = useState(null);
	const [observed, setObserved] = useState(null);
	if (isChatting && observed) setObserved(null);

	useEffect(() => {
		const distanceTo = (conversation, user) => Math.min(...conversation.residentIds.map((residentId) => {
			const position = residentPositions.current.get(residentId);
			return position ? Math.hypot(position.x - user.x, position.z - user.z) : Infinity;
		}));
		const interval = setInterval(() => {
			const user = playerState.current?.footPosition;
			const [nearest] = conversations
				.map((conversation) => ({ conversation, distance: user ? distanceTo(conversation, user) : Infinity }))
				.filter(({ distance }) => distance <= LISTEN_DISTANCE)
				.sort((a, b) => a.distance - b.distance);
			const near = nearest?.conversation ?? null;
			setNearby((current) => (current?.id === near?.id ? current : near && { id: near.id, names: near.names }));
		}, CHECK_EVERY_MS);
		return () => clearInterval(interval);
	}, [playerState, residentPositions, conversations]);

	return {
		observed,
		observedConversation: conversations.find((conversation) => conversation.id === observed?.id) ?? null,
		nearby: isChatting ? null : nearby,
		listenIn: () => setObserved(nearby),
		stopListening: () => setObserved(null),
	};
}
