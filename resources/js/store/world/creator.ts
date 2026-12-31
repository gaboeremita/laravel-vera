import { route } from 'ziggy-js';
import type { RouteList } from 'ziggy-js';
import type { EndedQuestStatus } from '../../types/quests.ts';
import type { ExchangedItem, Inventory, InventoryHolder, KnownFact, Point, ResidentExpression, SessionObjectState, Zone } from '../../types/world.ts';
import type { ServerRequest } from '../../utils/api.ts';
import { withReason } from '../requestServer.ts';
import type { RequestMessages } from '../requestServer.ts';
import { serverApi } from '../serverApi.ts';
import { activitySettled } from './activityUses.ts';
import type { ActivityOutcome } from './activityUses.ts';
import { inventoryReceived } from './inventory.ts';
import { factForgotten, factsLearned } from './knownFacts.ts';
import { sessionParams } from './sessions.ts';
import type { ResidentOfSession, SessionIds, TravelArrival } from './sessions.ts';
import { creatorUnlocked, objectStateChanged, residentFrozen } from './visits.ts';

export interface CreatorObject {
	id: string;
	name: string;
	blocks: boolean;
	passable: boolean;
	activities: { id: string; name: string; responses: { index: number; summary: string }[] }[];
}

export interface CreatorRegion {
	id: number;
	name: string;
	zones: Pick<Zone, 'id' | 'name' | 'parentId' | 'outline'>[];
	passages: { id: string; name: string }[];
	objects: CreatorObject[];
}

export interface CreatorResident {
	id: number;
	name: string;
	portraitUrl: string | null;
	regionId: number;
	position: Point | null;
	zoneName: string | null;
	frozen: boolean;
	sentiments: Record<string, number>;
	recentActivities: { verb: string; target: string | null; reason: string | null; outcome: string | null; at: string }[];
}

export interface CreatorQuest {
	id: number;
	title: string;
	status: 'none' | 'available' | 'active' | EndedQuestStatus;
	beats: { id: string; text: string; finished: boolean }[];
	flags: string[];
}

export interface CreatorFact {
	id: number;
	label: string;
	known: boolean;
}

/** Everything the Creator menu shows about a world and one session of it. */
export interface CreatorOverview {
	regions: CreatorRegion[];
	spawn: { regionId: number | null; passageId: string | null };
	residents: CreatorResident[];
	sentimentNames: string[];
	quests: CreatorQuest[];
	facts: CreatorFact[];
	items: { id: number; name: string; cardImageUrl: ExchangedItem['cardImageUrl'] }[];
	credits: number | null;
}

/** Where the Creator menu sends the player: a zone, a passage, or the world's spawn. */
export interface TravelDestination {
	regionId?: number | null;
	zoneId?: string | null;
	passageId?: string | null;
	spawn?: boolean;
}

/** What a creator does to a resident that they say something about, and where they were before it. */
export interface CreatorMove {
	kind: 'summoned' | 'followed' | 'moved' | 'walked' | 'sent' | 'sent_home' | 'frozen' | 'unfrozen' | 'posed';
	fromRegionId: number | null;
	fromZoneName: string | null;
	poseName: string | null;
	posture: string | null;
	toZoneId: string | null;
}

interface CreatorLine {
	line: string;
	expression: ResidentExpression | null;
}

/** A change made from the Creator menu. `text` says what it does, in the menu's log and when it fails. */
export interface CreatorChange extends SessionIds {
	text: string;
}

type EndpointOf<RouteName> = RouteName extends `worlds.sessions.creator.${infer Endpoint}` ? Endpoint : never;
type CreatorEndpoint = EndpointOf<keyof RouteList>;
type RouteParams = Record<string, number | string | InventoryHolder>;
type ResidentChange = CreatorChange & Pick<ResidentOfSession, 'residentId'>;
type QuestChange = CreatorChange & { questId: number };

const creatorUrl = (endpoint: CreatorEndpoint, { worldId, sessionId }: SessionIds, params: RouteParams = {}) => route(`worlds.sessions.creator.${endpoint}`, { ...sessionParams({ worldId, sessionId }), ...params });

/** The request of a change, with the words the user hears when it fails. */
const changeRequest = (change: CreatorChange, method: ServerRequest['method'], endpoint: CreatorEndpoint, params?: RouteParams, body?: object): ServerRequest & RequestMessages => ({
	url: creatorUrl(endpoint, change, params),
	method,
	body,
	failure: `Couldn't finish "${change.text}"`,
});

const idsOf = ({ worldId, sessionId }: SessionIds): SessionIds => ({ worldId, sessionId });

export const creatorApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		creatorOverview: build.query<CreatorOverview, SessionIds>({
			query: (ids) => ({ url: creatorUrl('show', ids), failure: 'Unable to load the Creator menu' }),
			providesTags: ['Creator'],
		}),
		/** The lock screen says why a password is refused. */
		unlockCreator: build.mutation<unknown, SessionIds & { password: string }>({
			query: ({ password, ...ids }) => ({ url: creatorUrl('unlock', ids), method: 'POST', body: { password }, failure: () => null }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(() => dispatch(creatorUnlocked(idsOf(sent))), () => undefined);
			},
		}),

		travelAsCreator: build.mutation<TravelArrival, CreatorChange & { destination: TravelDestination; followerIds: number[] }>({
			query: ({ destination, followerIds, ...change }) => changeRequest(change, 'POST', 'travel', {}, { ...destination, followerIds }),
			invalidatesTags: ['Creator'],
		}),
		/** Puts a resident somewhere in the region the player is in. */
		summonResident: build.mutation<unknown, ResidentChange & { position: Point; facing: number }>({
			query: ({ residentId, position, facing, ...change }) => changeRequest(change, 'POST', 'residents.summon', { resident: residentId }, { position, facing }),
			invalidatesTags: ['Creator'],
		}),
		/** Puts a resident in a zone. Without a position the server chooses one in it. */
		sendResident: build.mutation<{ regionId: number; position: Point }, ResidentChange & { regionId: number; zoneId: string; position: Point | null }>({
			query: ({ residentId, regionId, zoneId, position, ...change }) => changeRequest(change, 'POST', 'residents.send', { resident: residentId }, { regionId, zoneId, position }),
			invalidatesTags: ['Creator'],
		}),
		sendResidentHome: build.mutation<unknown, ResidentChange>({
			query: ({ residentId, ...change }) => changeRequest(change, 'DELETE', 'residents.state.destroy', { resident: residentId }),
			invalidatesTags: ['Creator'],
		}),
		freezeResident: build.mutation<unknown, ResidentChange & { frozen: boolean }>({
			query: ({ residentId, frozen, ...change }) => changeRequest(change, 'PUT', 'residents.frozen.update', { resident: residentId }, { frozen }),
			onQueryStarted: async ({ residentId, frozen, ...change }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(() => dispatch(residentFrozen(idsOf(change), residentId, frozen)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),
		setSentiment: build.mutation<unknown, ResidentChange & { name: string; value: number }>({
			query: ({ residentId, name, value, ...change }) => changeRequest(change, 'PUT', 'residents.sentiments.update', { resident: residentId }, { values: { [name]: value } }),
			invalidatesTags: ['Creator'],
		}),
		/** Has the session go on with another conversation the player has with the resident. */
		switchConversation: build.mutation<unknown, ResidentChange & { conversationId: number }>({
			query: ({ residentId, conversationId, ...change }) => changeRequest(change, 'PUT', 'residents.conversation.update', { resident: residentId }, { conversationId }),
			invalidatesTags: ['Creator', 'SavedChat'],
		}),
		/** The line a resident opens with when the creator sends them to talk to another one. */
		writeOpening: build.mutation<CreatorLine, ResidentChange & { otherId: number }>({
			query: ({ residentId, otherId, ...change }) => changeRequest(change, 'POST', 'residents.opening', { resident: residentId }, { with: otherId }),
			invalidatesTags: ['Creator'],
		}),
		/** What a resident says about what the creator did to them. */
		writeReaction: build.mutation<CreatorLine, ResidentOfSession & { residentName: string; move: CreatorMove }>({
			query: ({ residentId, residentName, move, ...ids }) => ({ url: creatorUrl('residents.reaction', ids, { resident: residentId }), method: 'POST', body: move, failure: withReason(`${residentName} couldn't react to what you did`) }),
		}),

		startQuest: build.mutation<unknown, QuestChange>({
			query: ({ questId, ...change }) => changeRequest(change, 'POST', 'quests.start', { quest: questId }),
			invalidatesTags: ['Creator'],
		}),
		endQuest: build.mutation<unknown, QuestChange & { outcome: 'completed' | 'failed' }>({
			query: ({ questId, outcome, ...change }) => changeRequest(change, 'POST', 'quests.end', { quest: questId }, { outcome }),
			invalidatesTags: ['Creator'],
		}),
		reopenQuest: build.mutation<unknown, QuestChange>({
			query: ({ questId, ...change }) => changeRequest(change, 'POST', 'quests.reset', { quest: questId }),
			invalidatesTags: ['Creator'],
		}),
		/** Finishes a beat or takes that back. Answers with the beats that were undone with it. */
		setBeatFinished: build.mutation<{ undone: string[] }, QuestChange & { beatId: string; finished: boolean }>({
			query: ({ questId, beatId, finished, ...change }) => changeRequest(change, 'PUT', 'quests.beats.update', { quest: questId, beat: beatId }, { finished }),
			invalidatesTags: ['Creator'],
		}),
		setQuestFlag: build.mutation<unknown, QuestChange & { flag: string; on: boolean }>({
			query: ({ questId, flag, on, ...change }) => changeRequest(change, 'PUT', 'quests.flags.update', { quest: questId, flag }, { on }),
			invalidatesTags: ['Creator'],
		}),

		/** What anyone or anything in the session holds. */
		heldItems: build.query<ExchangedItem[], SessionIds & { holder: InventoryHolder }>({
			query: ({ holder, ...ids }) => creatorUrl('inventories.show', ids, { holder }),
			transformResponse: ({ items }: { items: ExchangedItem[] }) => items,
			providesTags: ['Creator'],
		}),
		moveItem: build.mutation<{ inventory: Inventory }, CreatorChange & { from: InventoryHolder; to: InventoryHolder; itemId: number; quantity: number }>({
			query: ({ from, to, itemId, quantity, ...change }) => changeRequest(change, 'POST', 'inventories.move', {}, { from, to, itemId, quantity }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived(idsOf(sent), data.inventory)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),
		grantItem: build.mutation<{ inventory: Inventory }, CreatorChange & { holder: InventoryHolder; itemId: number; quantity: number }>({
			query: ({ holder, itemId, quantity, ...change }) => changeRequest(change, 'POST', 'inventories.grant', {}, { holder, itemId, quantity }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived(idsOf(sent), data.inventory)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),
		/** Gives the player credits, or takes them with a negative amount. */
		changeCredits: build.mutation<{ inventory: Inventory }, CreatorChange & { amount: number }>({
			query: ({ amount, ...change }) => changeRequest(change, 'POST', 'credits.store', {}, { amount }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(inventoryReceived(idsOf(sent), data.inventory)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),

		/** Opens an object that blocks the way, or closes it. */
		setPassable: build.mutation<{ objectState: SessionObjectState }, CreatorChange & { regionId: number; objectId: string; passable: boolean }>({
			query: ({ regionId, objectId, passable, ...change }) => changeRequest(change, 'PUT', 'objects.passable.update', {}, { regionId, objectId, passable }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(objectStateChanged(idsOf(sent), data.objectState)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),
		setFactKnown: build.mutation<{ learnedFact: KnownFact | null }, CreatorChange & { factId: number; known: boolean }>({
			query: ({ factId, known, ...change }) => changeRequest(change, 'PUT', 'facts.update', { fact: factId }, { known }),
			onQueryStarted: async ({ factId, known, ...change }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data: { learnedFact } }) => dispatch(known ? factsLearned(idsOf(change), learnedFact && [learnedFact]) : factForgotten(idsOf(change), factId)), () => undefined);
			},
			invalidatesTags: ['Creator'],
		}),
		/** Uses an activity from anywhere, with the response the creator chose. */
		performActivityAsCreator: build.mutation<ActivityOutcome, CreatorChange & { regionId: number; objectId: string; activityId: string; response: number }>({
			query: ({ regionId, objectId, activityId, response, ...change }) => changeRequest(change, 'POST', 'activity-uses.store', {}, { regionId, objectId, activityId, response }),
			onQueryStarted: async (sent, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(activitySettled(idsOf(sent), data)), () => undefined);
			},
			invalidatesTags: ['Creator', 'ObjectStock'],
		}),
	}),
});

export const {
	useCreatorOverviewQuery,
	useSetSentimentMutation,
	useStartQuestMutation,
	useEndQuestMutation,
	useReopenQuestMutation,
	useSetBeatFinishedMutation,
	useSetQuestFlagMutation,
	useHeldItemsQuery,
	useMoveItemMutation,
	useGrantItemMutation,
	useChangeCreditsMutation,
	useSetPassableMutation,
	useSetFactKnownMutation,
} = creatorApi;
