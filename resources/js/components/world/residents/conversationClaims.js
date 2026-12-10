const USER = 'user';

/**
 * Who is on the way to talk to whom. Only one resident at a time can walk up
 * to somebody, so they claim that person first. A claim on a resident lasts
 * until their conversation starts; one on the user, until the user answers or
 * the invite runs out.
 */
export function createConversationClaims() {
	const claimers = new Map();
	const betweenResidents = () => [...claimers].filter(([target]) => target !== USER);

	return {
		/** Whether `claimerId` holds `target` now, having taken it or held it already. */
		claim(claimerId, target) {
			if (!claimers.has(target)) claimers.set(target, claimerId);
			return claimers.get(target) === claimerId;
		},
		release(claimerId, target) {
			if (claimers.get(target) === claimerId) claimers.delete(target);
		},
		claimerOf: (target) => claimers.get(target) ?? null,
		/** Whether a resident walks to another resident, or has one walking to them. */
		involves: (residentId) => betweenResidents().some(([target, claimerId]) => target === residentId || claimerId === residentId),
		/** Everyone in a conversation or a claim between residents, each with who they are busy with. */
		busyResidents(conversations) {
			const pairs = [...conversations.map((conversation) => conversation.residentIds), ...betweenResidents()];
			const talkingWith = new Map(pairs.flatMap(([first, second]) => [[first, second], [second, first]]));
			return [...talkingWith].map(([id, otherId]) => ({ id, talkingWith: otherId }));
		},
	};
}
