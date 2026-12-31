const USER = 'user';

/** Somebody to talk to: a resident, by their id, or the user. */
export type TalkTarget = number | typeof USER;

export interface BusyResident {
	id: number;
	talkingWith: number;
}

type Pair = [first: number, second: number];

export interface ConversationClaims {
	/** Whether `claimerId` holds `target` now, having taken it or held it already. */
	claim: (claimerId: number, target: TalkTarget) => boolean;
	release: (claimerId: number, target: TalkTarget) => void;
	claimerOf: (target: TalkTarget) => number | null;
	/** Whether a resident walks to another resident, or has one walking to them. */
	involves: (residentId: number) => boolean;
	/** Everyone in a conversation or a claim between residents, each with who they are busy with. */
	busyResidents: (conversations: { residentIds: Pair }[]) => BusyResident[];
}

/**
 * Who is on the way to talk to whom. Only one resident at a time can walk up
 * to somebody, so they claim that person first. A claim on a resident lasts
 * until their conversation starts; one on the user, until the user answers or
 * the invite runs out.
 */
export function createConversationClaims(): ConversationClaims {
	const claimers = new Map<TalkTarget, number>();
	const betweenResidents = () => [...claimers].flatMap(([target, claimerId]): Pair[] => (target === USER ? [] : [[target, claimerId]]));

	return {
		claim(claimerId, target) {
			if (!claimers.has(target)) claimers.set(target, claimerId);
			return claimers.get(target) === claimerId;
		},
		release(claimerId, target) {
			if (claimers.get(target) === claimerId) claimers.delete(target);
		},
		claimerOf: (target) => claimers.get(target) ?? null,
		involves: (residentId) => betweenResidents().some(([target, claimerId]) => target === residentId || claimerId === residentId),
		busyResidents(conversations) {
			const pairs = [...conversations.map((conversation) => conversation.residentIds), ...betweenResidents()];
			const talkingWith = new Map(pairs.flatMap(([first, second]): Pair[] => [[first, second], [second, first]]));
			return [...talkingWith].map(([id, otherId]) => ({ id, talkingWith: otherId }));
		},
	};
}
