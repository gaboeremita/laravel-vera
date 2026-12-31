import { route } from 'ziggy-js';
import type { InventoryHolder, StartingInventory } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';

/** Who and what starts a session with something: residents by their id, and objects by their region's id and their own. */
export interface StartingInventories {
	player: StartingInventory;
	residents: Record<number, StartingInventory>;
	objects: Record<number, Record<string, StartingInventory>>;
}

interface StartingInventoryUpdate {
	worldId: number;
	holder: InventoryHolder;
	inventory: StartingInventory;
}

function urlFor(world: number, holder: InventoryHolder) {
	switch (holder.type) {
		case 'player': return route('worlds.starting-inventories.player.update', { world });
		case 'resident': return route('worlds.starting-inventories.residents.update', { world, resident: holder.residentId });
		case 'object': return route('worlds.regions.objects.starting-inventory.update', { world, region: holder.regionId, object: holder.objectId });
	}
}

function place(starting: StartingInventories, holder: InventoryHolder, saved: StartingInventory) {
	switch (holder.type) {
		case 'player': starting.player = saved; break;
		case 'resident': starting.residents[holder.residentId] = saved; break;
		case 'object': starting.objects[holder.regionId] = { ...starting.objects[holder.regionId], [holder.objectId]: saved };
	}
}

/** What a holder starts every session with, or undefined when nothing was set for them. */
export function startingInventoryOf(starting: StartingInventories | undefined, holder: InventoryHolder): StartingInventory | undefined {
	switch (holder.type) {
		case 'player': return starting?.player;
		case 'resident': return starting?.residents[holder.residentId];
		case 'object': return starting?.objects[holder.regionId]?.[holder.objectId];
	}
}

const startingInventoriesApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		startingInventories: build.query<StartingInventories, number>({
			query: (world) => ({ url: route('worlds.starting-inventories.index', { world }), failure: 'Failed to load starting inventories' }),
			// The server sends an empty collection as a list, and these are looked up by id.
			transformResponse: ({ player, residents, objects }: StartingInventories) => ({ player, residents: { ...residents }, objects: { ...objects } }),
			providesTags: ['StartingInventory'],
		}),
		/** Its form shows why one is refused. The items are read again for how many places use each. */
		saveStartingInventory: build.mutation<StartingInventory, StartingInventoryUpdate>({
			query: ({ worldId, holder, inventory }) => ({ url: urlFor(worldId, holder), method: 'PUT', body: inventory, success: 'Starting inventory saved' }),
			onQueryStarted: async ({ worldId, holder }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(startingInventoriesApi.util.updateQueryData('startingInventories', worldId, (starting) => place(starting, holder, data))), () => undefined);
			},
			invalidatesTags: ['Item'],
		}),
	}),
});

export const { useStartingInventoriesQuery, useSaveStartingInventoryMutation } = startingInventoriesApi;
