import { route } from 'ziggy-js';
import type { ExchangedItem, Inventory, InventoryItem, ItemQuantity, KnownFact, Narration } from '../../types/world.ts';
import { inventoryChangeEntries, isReceivedMadeItem } from '../../utils/world/inventoryChanges.ts';
import { playSound } from '../../utils/world/soundCache.ts';
import { serverApi } from '../serverApi.ts';
import type { AppDispatch, RootState } from '../store.ts';
import { toastShown } from '../toasts.ts';
import { factsLearned } from './knownFacts.ts';
import { madeItemsReceived } from './madeItems.ts';
import { residentParams, sessionParams } from './sessions.ts';
import type { ResidentOfSession, SessionIds } from './sessions.ts';

/** A time credits went to or from the player. */
interface CreditHistoryEntry {
	amount: number;
	direction: 'in' | 'out';
	counterpart: string;
	reason: string;
	createdAt: string;
}

/** An item a vendor sells. */
export type Good = Pick<InventoryItem, 'itemId' | 'name' | 'description' | 'quantity' | 'basePrice' | 'cardImageUrl'>;

/** What the player hands to somebody. */
export interface GivenGoods {
	credits: number;
	items: ItemQuantity[];
}

export interface ObjectOfSession extends SessionIds {
	regionId: number;
	objectId: string;
}

/** What the player holds after an exchange, and how it reads in the chat. */
interface Handover {
	line: string;
	inventory: Inventory;
}

type ItemInUse = SessionIds & { item: Pick<InventoryItem, 'itemId' | 'name'> };

const itemParams = ({ item, ...ids }: ItemInUse) => ({ ...sessionParams(ids), item: item.itemId });
const objectParams = ({ objectId, ...ids }: ObjectOfSession) => ({ ...sessionParams(ids), object: objectId });

const inventoryApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** What the player holds in a session. */
		inventory: build.query<Inventory, SessionIds>({
			query: (ids) => ({ url: route('worlds.sessions.inventory.show', sessionParams(ids)), failure: 'Failed to load your inventory' }),
		}),
		creditHistory: build.query<CreditHistoryEntry[], SessionIds>({
			query: (ids) => route('worlds.sessions.credit-history.index', sessionParams(ids)),
		}),
	}),
});

/**
 * Shows what the player holds now and tells them what changed: a toast for
 * each change, with its sound when they received something. What a resident
 * made for them waits in `madeItems` for a card of its own.
 */
export const inventoryReceived = (ids: SessionIds, next: Inventory | null | undefined) => (dispatch: AppDispatch, getState: () => RootState): void => {
	if (!next) return;
	const { data: previous } = inventoryApi.endpoints.inventory.select(ids)(getState());
	const changes = inventoryChangeEntries(previous ?? null, next);
	const made = changes.filter(isReceivedMadeItem).flatMap(({ item }) => item ?? []);
	if (made.length > 0) dispatch(madeItemsReceived(made));
	changes.forEach((change) => {
		if (!isReceivedMadeItem(change)) dispatch(toastShown(change.text, 'info', { imageUrl: change.imageUrl }));
		if (change.delta > 0 && change.sound) playSound(change.sound).catch(() => dispatch(toastShown(`Couldn't play the sound for ${change.text.replace(/^\+\d+ /, '')}`)));
	});
	if (previous) dispatch(inventoryApi.util.updateQueryData('inventory', ids, () => next));
	else void dispatch(inventoryApi.util.upsertQueryData('inventory', ids, next));
};

export const exchangesApi = inventoryApi.injectEndpoints({
	endpoints: (build) => ({
		examineItem: build.mutation<Narration & { learnedFacts: KnownFact[] }, ItemInUse>({
			query: (use) => ({ url: route('worlds.sessions.items.examine', itemParams(use)), failure: `Unable to examine ${use.item.name}` }),
			onQueryStarted: async ({ item, ...ids }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(factsLearned(ids, data.learnedFacts)), () => undefined);
			},
		}),
		/** Uses an item, the way the player says when it asks for one. */
		tryItem: build.mutation<Narration & { inventory: Inventory }, ItemInUse & { attempt: string | null }>({
			query: ({ attempt, ...use }) => ({ url: route('worlds.sessions.items.use', itemParams(use)), method: 'POST', body: { attempt }, failure: `Unable to use ${use.item.name}` }),
			onQueryStarted: async ({ item, attempt, ...ids }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived(ids, data.inventory)), () => undefined);
			},
		}),
		/** What the player can take from an object right now. */
		objectStock: build.query<ExchangedItem[], ObjectOfSession>({
			query: ({ regionId, ...object }) => ({ url: route('worlds.sessions.objects.show', { ...objectParams({ regionId, ...object }), regionId }), failure: () => 'Unable to see what is here to take' }),
			transformResponse: ({ takeable }: { takeable: ExchangedItem[] }) => takeable,
			providesTags: ['ObjectStock'],
		}),
		takeItem: build.mutation<{ inventory: Inventory }, ObjectOfSession & { item: ExchangedItem }>({
			query: ({ item, ...object }) => ({ url: route('worlds.sessions.objects.take', objectParams(object)), method: 'POST', body: { regionId: object.regionId, itemId: item.itemId }, failure: `Unable to take ${item.name}` }),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived({ worldId, sessionId }, data.inventory)), () => undefined);
			},
			invalidatesTags: ['ObjectStock'],
		}),
		/** What a resident has for sale. */
		goods: build.query<Good[], ResidentOfSession & { residentName: string }>({
			query: ({ residentName, ...resident }) => ({ url: route('worlds.sessions.residents.goods.index', residentParams(resident)), failure: `Unable to see what ${residentName} sells` }),
		}),
		handOver: build.mutation<Handover, ResidentOfSession & GivenGoods>({
			query: ({ worldId, sessionId, ...given }) => ({ url: route('worlds.sessions.handovers.store', sessionParams({ worldId, sessionId })), method: 'POST', body: given, failure: 'Unable to hand that over' }),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived({ worldId, sessionId }, data.inventory)), () => undefined);
			},
		}),
		answerHandoverRequest: build.mutation<Handover, SessionIds & { requestId: number; accept: boolean }>({
			query: ({ requestId, accept, ...ids }) => ({ url: route('worlds.sessions.handover-requests.answer', { ...sessionParams(ids), handoverRequest: requestId }), method: 'POST', body: { accept }, failure: 'Unable to send your answer' }),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived({ worldId, sessionId }, data.inventory)), () => undefined);
			},
		}),
		/** Withdraws what a resident asked for in a conversation and got no answer to. */
		withdrawHandoverRequests: build.mutation<unknown, SessionIds & { conversationId: number }>({
			query: ({ conversationId, ...ids }) => ({ url: route('worlds.sessions.conversations.handover-requests.cancel', { ...sessionParams(ids), conversation: conversationId }), method: 'POST', failure: () => 'Unable to withdraw the unanswered request' }),
		}),
	}),
});

export const { useInventoryQuery, useCreditHistoryQuery } = inventoryApi;
export const { useObjectStockQuery, useTakeItemMutation, useGoodsQuery, useHandOverMutation, useAnswerHandoverRequestMutation } = exchangesApi;
