import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { serverApi } from '../../../resources/js/store/serverApi.ts';
import { store } from '../../../resources/js/store/store.ts';
import { activityUsesApi } from '../../../resources/js/store/world/activityUses.ts';
import { exchangesApi } from '../../../resources/js/store/world/inventory.ts';
import { knownFactsApi } from '../../../resources/js/store/world/knownFacts.ts';
import { residentConversationsApi } from '../../../resources/js/store/world/residentConversations.ts';
import { regionEntered, visitsApi } from '../../../resources/js/store/world/visits.ts';

const uris = {
	'worlds.show': 'worlds/{world}',
	'worlds.regions.show': 'worlds/{world}/regions/{region}',
	'worlds.sessions.index': 'worlds/{world}/sessions',
	'worlds.sessions.resume': 'worlds/{world}/sessions/{session}/resume',
	'worlds.sessions.inventory.show': 'worlds/{world}/sessions/{session}/inventory',
	'worlds.sessions.known-facts.index': 'worlds/{world}/sessions/{session}/known-facts',
	'worlds.sessions.objects.show': 'worlds/{world}/sessions/{session}/objects/{object}',
	'worlds.sessions.activity-uses.store': 'worlds/{world}/sessions/{session}/activity-uses',
	'worlds.sessions.conversations.turns.store': 'worlds/{world}/sessions/{session}/conversations/{residentConversation}/turns',
};
Object.assign(globalThis, { Ziggy: { url: 'http://vera.test', port: null, defaults: {}, routes: Object.fromEntries(Object.entries(uris).map(([name, uri]) => [name, { uri, methods: ['GET', 'HEAD', 'POST'] }])) } });

const ids = { worldId: 1, sessionId: 7 };
const coin = { itemId: 3, name: 'Coin', quantity: 1, cardImageUrl: null, sound: null, madeBy: null };
const session = { id: 7, regionId: 2, position: null, arrivalFacing: null, objectStates: [], residentStates: {}, frozenResidentIds: [], creatorUnlocked: false };

let answers: Record<string, { body: unknown; status?: number }>;
let sent: string[];
mock.method(globalThis, 'fetch', (url: string, { method = 'GET' }: RequestInit = {}) => {
	const request = `${method} ${new URL(url).pathname}`;
	sent.push(request);
	const { body, status = 200 } = answers[request] ?? { body: { message: `No answer for ${request}` }, status: 500 };
	return Promise.resolve(new Response(JSON.stringify(body), { status }));
});

const openVisit = () => store.dispatch(visitsApi.endpoints.visit.initiate(ids));
const visit = () => {
	const { data } = visitsApi.endpoints.visit.select(ids)(store.getState());
	assert.ok(data);
	return data;
};
const settled = () => Promise.all(store.dispatch(serverApi.util.getRunningQueriesThunk()));
const toasts = () => store.getState().toasts.map(({ message }) => message);

beforeEach(() => {
	sent = [];
	answers = {
		'GET /worlds/1': { body: { id: 1, name: 'The Valley', spawnRegionId: 2, residents: [], regions: [] } },
		'GET /worlds/1/regions/2': { body: { id: 2, name: 'Chapel', environmentUrl: '/chapel.glb' } },
		'GET /worlds/1/regions/4': { body: { id: 4, name: 'Market', environmentUrl: '/market.glb' } },
		'GET /worlds/1/sessions': { body: [session] },
		'POST /worlds/1/sessions/7/resume': { body: { regionId: 2, position: { x: 1, y: 0, z: 1 }, arrivalFacing: 0.5 } },
		'GET /worlds/1/sessions/7/inventory': { body: { credits: 10, items: [] } },
		'GET /worlds/1/sessions/7/known-facts': { body: [{ factId: 1, topic: 'The well', summary: 'It is dry.', sourceName: 'Ana' }] },
		'GET /worlds/1/sessions/7/objects/altar': { body: { takeable: [coin] } },
	};
});

afterEach(() => {
	store.dispatch(serverApi.util.resetApiState());
});

test('opening a session puts the player where resuming it says', async () => {
	await openVisit();

	assert.partialDeepStrictEqual(visit(), { regionId: 2, arrivalFacing: 0.5, session: { id: 7, position: { x: 1, y: 0, z: 1 } } });
});

test('arriving in a region leaves the one before and brings the session as it is there', async () => {
	await openVisit();
	answers['GET /worlds/1/sessions'] = { body: [{ ...session, regionId: 4, position: { x: 9, y: 0, z: 9 } }] };
	let regionWhenLeaving: number | null = null;

	const hasArrived = await store.dispatch(regionEntered(ids, { regionId: 4, position: { x: 9, y: 0, z: 9 }, facing: 1 }, () => { regionWhenLeaving = visit().regionId; }));

	assert.equal(hasArrived, true);
	assert.equal(regionWhenLeaving, 2);
	assert.partialDeepStrictEqual(visit(), { regionId: 4, arrivalFacing: 1, session: { regionId: 4, position: { x: 9, y: 0, z: 9 } } });
});

test('a region that cannot be read leaves the player where they are', async () => {
	await openVisit();
	answers['GET /worlds/1/regions/4'] = { body: { message: 'The region is gone' }, status: 404 };
	const onLeave = mock.fn();

	assert.equal(await store.dispatch(regionEntered(ids, { regionId: 4, position: { x: 0, y: 0, z: 0 }, facing: 0 }, onLeave)), false);

	assert.equal(visit().regionId, 2);
	assert.equal(onLeave.mock.callCount(), 0);
	assert.equal(toasts().at(-1), 'The region is gone');
});

test('an activity changes what the player holds and knows, its object, and what is left to take', async () => {
	const object = { ...ids, regionId: 2, objectId: 'altar' };
	await Promise.all([
		openVisit(),
		store.dispatch(exchangesApi.endpoints.inventory.initiate(ids)),
		store.dispatch(knownFactsApi.endpoints.knownFacts.initiate(ids)),
		store.dispatch(exchangesApi.endpoints.objectStock.initiate(object)),
	]);
	const objectState = { regionId: 2, objectId: 'altar', state: { passable: true } };
	answers['POST /worlds/1/sessions/7/activity-uses'] = { body: { allowed: true, narration: null, action: null, changes: null, inventory: { credits: 5, items: [coin] }, learnedFacts: [{ factId: 2, topic: 'The key', summary: 'Under the altar.', sourceName: 'Altar' }], objectState } };
	sent = [];

	await store.dispatch(activityUsesApi.endpoints.performActivity.initiate({ ...object, activity: { id: 'pray', name: 'Pray' }, attempt: null }, { track: false }));
	await settled();

	assert.partialDeepStrictEqual(exchangesApi.endpoints.inventory.select(ids)(store.getState()).data, { credits: 5, items: [{ itemId: 3 }] });
	assert.partialDeepStrictEqual(knownFactsApi.endpoints.knownFacts.select(ids)(store.getState()).data, [{ factId: 2 }, { factId: 1 }]);
	assert.deepEqual(visit().session?.objectStates, [objectState]);
	assert.deepEqual(sent, ['POST /worlds/1/sessions/7/activity-uses', 'GET /worlds/1/sessions/7/objects/altar']);
	assert.deepEqual(toasts().slice(-3).sort(), ['+1 Coin', '-5 credits', 'You learned something: The key'].sort());
});

test('a conversation asked for its next line too soon says when to ask again, and shows nothing', async () => {
	answers['POST /worlds/1/sessions/7/conversations/6/turns'] = { body: { status: 'wait', retryIn: 4 }, status: 429 };
	const shown = toasts().length;

	const { error } = await store.dispatch(residentConversationsApi.endpoints.sayNextLine.initiate({ ...ids, conversationId: 6, names: ['Ana', 'Leo'], moment: {} }, { track: false }));

	assert.partialDeepStrictEqual(error, { status: 429, retryIn: 4 });
	assert.equal(toasts().length, shown);
});
