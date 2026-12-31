import { route } from 'ziggy-js';
import type { Inventory, InventoryChanges, KnownFact, SessionObjectState } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';
import type { AppDispatch } from '../store.ts';
import { inventoryReceived } from './inventory.ts';
import type { ObjectOfSession } from './inventory.ts';
import { factsLearned } from './knownFacts.ts';
import { sessionParams } from './sessions.ts';
import type { SessionIds } from './sessions.ts';
import { objectStateChanged } from './visits.ts';

/** What the server answers when the player uses an activity with terms. */
export interface ActivityOutcome {
	allowed: boolean;
	narration: string | null;
	action: string | null;
	inventory: Inventory | null;
	changes: InventoryChanges | null;
	learnedFacts: KnownFact[];
	objectState: SessionObjectState | null;
}

interface ActivityUse extends ObjectOfSession {
	activity: { id: string; name: string };
	attempt: string | null;
}

/** Shows everything an activity changed: what the player holds and knows, and its object. */
export const activitySettled = (ids: SessionIds, { inventory, learnedFacts, objectState }: ActivityOutcome) => (dispatch: AppDispatch): void => {
	dispatch(inventoryReceived(ids, inventory));
	dispatch(factsLearned(ids, learnedFacts));
	if (objectState) dispatch(objectStateChanged(ids, objectState));
};

export const activityUsesApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** Has the server check and settle the terms of an activity. */
		performActivity: build.mutation<ActivityOutcome, ActivityUse>({
			query: ({ regionId, objectId, activity, attempt, ...ids }) => ({
				url: route('worlds.sessions.activity-uses.store', sessionParams(ids)),
				method: 'POST',
				body: { regionId, objectId, activityId: activity.id, attempt },
				failure: `Unable to ${activity.name.toLowerCase()}`,
			}),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(activitySettled({ worldId, sessionId }, data)), () => undefined);
			},
			invalidatesTags: (outcome) => (outcome?.allowed ? ['ObjectStock'] : []),
		}),
	}),
});
