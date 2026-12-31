import { route } from 'ziggy-js';
import type { Activity, ActivityTerms } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';
import { regionsApi } from './regions.ts';
import type { RegionOfWorld } from './regions.ts';

/** What the user sets about an activity. */
export type ActivityTermsDraft = Pick<ActivityTerms, 'responses' | 'vendorResidentId'>;

interface ActivityOfObject extends RegionOfWorld {
	objectId: string;
	activity: Pick<Activity, 'id' | 'name'>;
}

const paramsOf = ({ worldId, regionId, objectId, activity }: ActivityOfObject) => ({ world: worldId, region: regionId, object: objectId, activity: activity.id });

/** Puts the terms of an activity in its cached region, or takes them out. */
const termsChanged = ({ worldId, regionId, objectId, activity }: ActivityOfObject, terms: ActivityTerms | null) => regionsApi.util.updateQueryData('region', { worldId, regionId }, (region) => {
	const others = (region.activityTerms ?? []).filter((current) => current.objectId !== objectId || current.activityId !== activity.id);
	region.activityTerms = terms ? [...others, terms] : others;
});

export const { useSaveActivityTermsMutation, useClearActivityTermsMutation } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The items are read again for how many places use each. */
		saveActivityTerms: build.mutation<ActivityTerms, ActivityOfObject & { draft: ActivityTermsDraft }>({
			query: ({ draft, ...activity }) => ({ url: route('worlds.regions.activity-terms.update', paramsOf(activity)), method: 'PUT', body: draft, success: `${activity.activity.name} saved`, failure: 'Unable to save the responses' }),
			onQueryStarted: async (activity, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(termsChanged(activity, data)), () => undefined);
			},
			invalidatesTags: ['Item'],
		}),
		clearActivityTerms: build.mutation<unknown, ActivityOfObject>({
			query: (activity) => ({ url: route('worlds.regions.activity-terms.destroy', paramsOf(activity)), method: 'DELETE', success: `${activity.activity.name} is free again`, failure: 'Unable to clear the responses' }),
			onQueryStarted: async (activity, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(() => dispatch(termsChanged(activity, null)), () => undefined);
			},
			invalidatesTags: ['Item'],
		}),
	}),
});
