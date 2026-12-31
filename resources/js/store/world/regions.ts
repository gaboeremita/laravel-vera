import { route } from 'ziggy-js';
import type { Region, RegionSettings } from '../../types/world.ts';
import { toFormData } from '../../utils/api.ts';
import type { LayoutWarning } from '../../utils/world/layoutWarnings.ts';
import type { PassageEnd } from '../../utils/world/passages.ts';
import { serverApi } from '../serverApi.ts';
import { FACT_LIST } from './facts.ts';

export interface RegionOfWorld {
	worldId: number;
	regionId: number;
}

/** What the user writes about a region. */
export interface RegionFields extends Pick<Region, 'name' | 'slug' | 'description' | 'assistantContextPrompt' | 'npcContextPrompt'> {
	settings: RegionSettings;
}

/** A region to save. One without an id is created, and needs an environment. */
interface RegionUpdate {
	worldId: number;
	regionId: number | null;
	fields: RegionFields;
	environment: File | null;
}

/** What the server answers when a region is saved. It leaves out the activity terms. */
interface SavedRegion extends Region {
	layoutWarnings: LayoutWarning[];
	removedLinks?: string[];
}

export const regionsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		region: build.query<Region, RegionOfWorld>({
			query: ({ worldId, regionId }) => ({ url: route('worlds.regions.show', { world: worldId, region: regionId }), failure: 'Failed to load region' }),
			providesTags: ['Region'],
		}),
		/** The saved region shows at once, because its form lets go of the user's edits as soon as it is saved. */
		saveRegion: build.mutation<SavedRegion, RegionUpdate>({
			query: ({ worldId, regionId, fields: { name, slug, description, assistantContextPrompt, npcContextPrompt, settings }, environment }) => ({
				...(regionId === null
					? { url: route('worlds.regions.store', { world: worldId }), method: 'POST' }
					: { url: route('worlds.regions.update', { world: worldId, region: regionId }), method: 'PATCH' }),
				body: toFormData({ name, slug, description, assistantContextPrompt, npcContextPrompt, settings: JSON.stringify(settings), environment }),
				success: 'Region saved',
				failure: 'Failed to save region',
			}),
			onQueryStarted: async ({ worldId, regionId }, { dispatch, queryFulfilled }) => {
				if (regionId === null) return;
				const show = ({ layoutWarnings, removedLinks, ...saved }: SavedRegion) => dispatch(regionsApi.util.updateQueryData('region', { worldId, regionId }, (region) => { Object.assign(region, saved); }));
				await queryFulfilled.then(({ data }) => show(data), () => undefined);
			},
			invalidatesTags: ['World'],
		}),
		/** Its residents go with it, and what they and its objects held. The region itself isn't read again: its form may still be open. */
		deleteRegion: build.mutation<unknown, RegionOfWorld>({
			query: ({ worldId, regionId }) => ({ url: route('worlds.regions.destroy', { world: worldId, region: regionId }), method: 'DELETE', success: 'Region deleted', failure: 'Failed to delete region' }),
			invalidatesTags: ['World', 'Resident', 'Item', 'StartingInventory', FACT_LIST],
		}),
		/** Links a passage to another one, or takes its link away when there is no target. */
		linkPassage: build.mutation<unknown, RegionOfWorld & { passageId: string; target: PassageEnd | null }>({
			query: ({ worldId, regionId, passageId, target }) => {
				const params = { world: worldId, region: regionId, passage: passageId };
				return {
					...(target
						? { url: route('worlds.regions.passages.link.update', params), method: 'PUT', body: { targetRegionId: target.regionId, targetPassageId: target.passageId } }
						: { url: route('worlds.regions.passages.link.destroy', params), method: 'DELETE' }),
					failure: 'Unable to save the link',
				};
			},
			invalidatesTags: ['World', 'Region'],
		}),
		uploadTrack: build.mutation<unknown, RegionOfWorld & { track: File }>({
			query: ({ worldId, regionId, track }) => ({ url: route('worlds.regions.track.store', { world: worldId, region: regionId }), method: 'POST', body: toFormData({ track }), success: 'Track updated', failure: 'Failed to upload track' }),
			invalidatesTags: ['Region'],
		}),
		deleteTrack: build.mutation<unknown, RegionOfWorld>({
			query: ({ worldId, regionId }) => ({ url: route('worlds.regions.track.destroy', { world: worldId, region: regionId }), method: 'DELETE', success: 'Track removed', failure: 'Failed to remove track' }),
			invalidatesTags: ['Region'],
		}),
	}),
});

export const {
	useRegionQuery,
	useSaveRegionMutation,
	useDeleteRegionMutation,
	useLinkPassageMutation,
	useUploadTrackMutation,
	useDeleteTrackMutation,
} = regionsApi;
