import type { Resident } from '../../../types/world.ts';

/**
 * The resident who opens a conversation when a session begins: the first one
 * in the region who greets on arrival, while the session has no conversation yet.
 */
export function greetingResident(residents: Resident[], session: { hasConversations: boolean } | null | undefined): Resident | null {
	if (!session || session.hasConversations) return null;
	return residents.find((resident) => resident.behaviorSettings?.greetOnArrival === true) ?? null;
}
