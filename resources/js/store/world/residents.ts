import { route } from 'ziggy-js';
import type { Point, Resident, ZoneAccess } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';
import { FACT_LIST } from './facts.ts';
import type { RegionOfWorld } from './regions.ts';
import { worldsApi } from './worlds.ts';

/** Where and how a character lives in a region, as it is saved. */
export interface Placement extends Omit<Resident, 'id' | 'regionId' | 'assistant' | 'zoneAccess'> {
	position: Point;
	zoneAccess: ZoneAccess | null;
}

interface AssistantInRegion extends RegionOfWorld {
	assistantId: number;
}

const paramsOf = ({ worldId, regionId, assistantId }: AssistantInRegion) => ({ world: worldId, region: regionId, assistant: assistantId });

const residentPlaced = (worldId: number, resident: Resident) => worldsApi.util.updateQueryData('world', worldId, (world) => {
	world.residents = [...world.residents.filter(({ assistant }) => assistant.id !== resident.assistant.id), resident];
});

export const { usePlaceResidentMutation, useMoveResidentMutation, useRemoveResidentMutation } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** Makes a character a resident of a region, or changes how they live there. */
		placeResident: build.mutation<Resident, AssistantInRegion & { placement: Placement }>({
			query: ({ placement, ...assistant }) => ({ url: route('worlds.regions.residents.upsert', paramsOf(assistant)), method: 'PUT', body: placement, failure: 'Unable to save resident' }),
			onQueryStarted: async ({ worldId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(residentPlaced(worldId, data)), () => undefined);
			},
			invalidatesTags: ['Resident'],
		}),
		moveResident: build.mutation<Resident, AssistantInRegion>({
			query: (assistant) => ({ url: route('worlds.regions.residents.move', paramsOf(assistant)), method: 'POST', failure: 'Unable to move resident' }),
			invalidatesTags: ['Resident'],
		}),
		/** What they held and sold goes with them. Their own facts aren't read again: they may still be on screen. */
		removeResident: build.mutation<unknown, AssistantInRegion>({
			query: (assistant) => ({ url: route('worlds.regions.residents.destroy', paramsOf(assistant)), method: 'DELETE', failure: 'Unable to remove resident' }),
			invalidatesTags: ['Resident', 'Region', 'Item', 'StartingInventory', FACT_LIST],
		}),
	}),
});
