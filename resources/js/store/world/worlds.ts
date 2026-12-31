import { route } from 'ziggy-js';
import type { RegionSummary, Resident, World } from '../../types/world.ts';
import { toFormData } from '../../utils/api.ts';
import type { SentimentDefinition } from '../../utils/sentiments.ts';
import { serverApi } from '../serverApi.ts';

/** A world opened on its own, with its regions and residents. */
export interface OpenWorld extends World {
	regions: RegionSummary[];
	residents: Resident[];
}

interface NewWorld extends Pick<World, 'name' | 'slug'> {
	description: string | null;
	assistantContextPrompt: string | null;
	npcContextPrompt: string | null;
	creatorPassword: string | null;
	sentimentDefinitions: SentimentDefinition[];
}

interface WorldPayload extends NewWorld, Pick<World, 'spawnRegionId' | 'spawnPassageId' | 'narratorModelId' | 'reviewReveals'> {
	clearCreatorPassword: boolean;
}

/** A picture of a world, or of one of its regions. */
interface NewWorldImage {
	worldId: number;
	regionId?: number;
	kind: 'card' | 'portrait';
	image: File;
}

const WORLD_LIST = { type: 'World', id: 'list' } as const;

export const worldsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		worlds: build.query<World[], void>({
			query: () => ({ url: route('worlds.index'), failure: 'Failed to load worlds' }),
			providesTags: [WORLD_LIST],
		}),
		world: build.query<OpenWorld, number>({
			query: (world) => ({ url: route('worlds.show', { world }), failure: 'Failed to load the world' }),
			providesTags: ['World', 'Resident'],
		}),
		createWorld: build.mutation<World, NewWorld>({
			query: (world) => ({ url: route('worlds.store'), method: 'POST', body: world, failure: 'Failed to create world' }),
			invalidatesTags: ['World'],
		}),
		/** The saved world shows at once, because its form lets go of the user's edits as soon as it is saved. */
		updateWorld: build.mutation<OpenWorld, { worldId: number; payload: WorldPayload }>({
			query: ({ worldId, payload }) => ({ url: route('worlds.update', { world: worldId }), method: 'PATCH', body: payload, success: 'World saved', failure: 'Failed to save world' }),
			onQueryStarted: async ({ worldId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(worldsApi.util.updateQueryData('world', worldId, () => data)), () => undefined);
			},
			invalidatesTags: ['World'],
		}),
		/** Only the list is read again: the page of the deleted world may still be open. */
		deleteWorld: build.mutation<unknown, number>({
			query: (world) => ({ url: route('worlds.destroy', { world }), method: 'DELETE', success: 'World deleted', failure: 'Failed to delete world' }),
			invalidatesTags: [WORLD_LIST],
		}),
		uploadWorldImage: build.mutation<unknown, NewWorldImage>({
			query: ({ worldId, regionId, kind, image }) => ({
				url: regionId === undefined ? route(`worlds.image.${kind}.store`, { world: worldId }) : route(`worlds.regions.image.${kind}.store`, { world: worldId, region: regionId }),
				method: 'POST',
				body: toFormData({ image }),
				success: `${kind === 'card' ? 'Card' : 'Portrait'} image updated`,
				failure: `Failed to upload ${kind} image`,
			}),
			invalidatesTags: (_answer, _error, { regionId }) => [regionId === undefined ? 'World' : 'Region'],
		}),
	}),
});

export const {
	useWorldsQuery,
	useWorldQuery,
	useCreateWorldMutation,
	useUpdateWorldMutation,
	useDeleteWorldMutation,
	useUploadWorldImageMutation,
} = worldsApi;
