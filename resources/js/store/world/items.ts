import { route } from 'ziggy-js';
import type { Item } from '../../types/world.ts';
import { toFormData } from '../../utils/api.ts';
import { serverApi } from '../serverApi.ts';

/** An item as the server saves it. Its image and its sound are uploaded apart. */
export type ItemPayload = Omit<Item, 'id' | 'cardImageUrl' | 'soundUrl' | 'soundHash' | 'usage'>;

interface ItemOfWorld {
	worldId: number;
	itemId: number;
}

export const {
	useItemsQuery,
	useSaveItemMutation,
	useDeleteItemMutation,
	useUploadItemImageMutation,
	useUploadItemSoundMutation,
	useDeleteItemSoundMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		items: build.query<Item[], number>({
			query: (world) => ({ url: route('worlds.items.index', { world }), failure: 'Failed to load items' }),
			providesTags: ['Item'],
		}),
		/** An item without an id is created. */
		saveItem: build.mutation<Item, { worldId: number; itemId: number | null; payload: ItemPayload }>({
			query: ({ worldId, itemId, payload }) => (itemId === null
				? { url: route('worlds.items.store', { world: worldId }), method: 'POST', body: payload, success: ({ name }: Item) => `${name} created`, failure: 'Failed to create item' }
				: { url: route('worlds.items.update', { world: worldId, item: itemId }), method: 'PATCH', body: payload, success: 'Item saved', failure: 'Failed to save item' }),
			invalidatesTags: ['Item'],
		}),
		/** The server also takes the item out of every starting inventory and activity. */
		deleteItem: build.mutation<unknown, { worldId: number; item: Pick<Item, 'id' | 'name'> }>({
			query: ({ worldId, item }) => ({ url: route('worlds.items.destroy', { world: worldId, item: item.id }), method: 'DELETE', success: `${item.name} deleted`, failure: 'Failed to delete item' }),
			invalidatesTags: ['Item', 'StartingInventory', 'Region'],
		}),
		uploadItemImage: build.mutation<unknown, ItemOfWorld & { image: File; failure?: string }>({
			query: ({ worldId, itemId, image, failure = 'Failed to upload image' }) => ({ url: route('worlds.items.image.card.store', { world: worldId, item: itemId }), method: 'POST', body: toFormData({ image }), failure }),
			invalidatesTags: ['Item'],
		}),
		uploadItemSound: build.mutation<unknown, ItemOfWorld & { sound: File; failure?: string }>({
			query: ({ worldId, itemId, sound, failure = 'Failed to upload sound' }) => ({ url: route('worlds.items.sound.store', { world: worldId, item: itemId }), method: 'POST', body: toFormData({ sound }), failure }),
			invalidatesTags: ['Item'],
		}),
		deleteItemSound: build.mutation<unknown, ItemOfWorld>({
			query: ({ worldId, itemId }) => ({ url: route('worlds.items.sound.destroy', { world: worldId, item: itemId }), method: 'DELETE', failure: 'Failed to remove sound' }),
			invalidatesTags: ['Item'],
		}),
	}),
});
