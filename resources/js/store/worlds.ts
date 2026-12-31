import { route } from 'ziggy-js';
import type { World } from '../types/world.ts';
import type { SentimentDefinition } from '../utils/sentiments.ts';
import { serverApi } from './serverApi.ts';

interface NewWorld extends Pick<World, 'name' | 'slug'> {
	description: string | null;
	assistantContextPrompt: string | null;
	npcContextPrompt: string | null;
	creatorPassword: string | null;
	sentimentDefinitions: SentimentDefinition[];
}

export const { useWorldsQuery, useWorldQuery, useCreateWorldMutation, useDeleteWorldMutation } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		worlds: build.query<World[], void>({
			query: () => ({ url: route('worlds.index'), failure: 'Failed to load worlds' }),
			providesTags: ['World'],
		}),
		world: build.query<World, number>({
			query: (world) => ({ url: route('worlds.show', { world }), failure: 'Failed to load the world' }),
			providesTags: ['World'],
		}),
		createWorld: build.mutation<World, NewWorld>({
			query: (world) => ({ url: route('worlds.store'), method: 'POST', body: world, failure: 'Failed to create world' }),
			invalidatesTags: ['World'],
		}),
		deleteWorld: build.mutation<unknown, number>({
			query: (world) => ({ url: route('worlds.destroy', { world }), method: 'DELETE', failure: 'Failed to delete world' }),
			invalidatesTags: ['World'],
		}),
	}),
});
