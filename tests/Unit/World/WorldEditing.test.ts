import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { serverApi } from '../../../resources/js/store/serverApi.ts';
import { store } from '../../../resources/js/store/store.ts';
import { regionsApi } from '../../../resources/js/store/world/regions.ts';
import { worldsApi } from '../../../resources/js/store/world/worlds.ts';
import type { RegionFields } from '../../../resources/js/store/world/regions.ts';

const uris = { 'worlds.index': 'worlds', 'worlds.show': 'worlds/{world}', 'worlds.destroy': 'worlds/{world}', 'worlds.regions.show': 'worlds/{world}/regions/{region}', 'worlds.regions.update': 'worlds/{world}/regions/{region}' };
Object.assign(globalThis, { Ziggy: { url: 'http://vera.test', port: null, defaults: {}, routes: Object.fromEntries(Object.entries(uris).map(([name, uri]) => [name, { uri, methods: ['GET', 'HEAD', 'PATCH', 'DELETE'] }])) } });

const answers: Record<string, unknown> = {
	'GET /worlds': [{ id: 1, name: 'The Valley' }],
	'GET /worlds/1': { id: 1, name: 'The Valley', regions: [], residents: [] },
	'DELETE /worlds/1': {},
	'GET /worlds/1/regions/2': { id: 2, name: 'Chapel', activityTerms: [{ objectId: 'altar', activityId: 'pray', responses: [], vendorResidentId: 5 }] },
	'PATCH /worlds/1/regions/2': { id: 2, name: 'Old Chapel', layoutWarnings: [] },
};
const sent: string[] = [];
mock.method(globalThis, 'fetch', (url: string, { method = 'GET' }: RequestInit = {}) => {
	const request = `${method} ${new URL(url).pathname}`;
	sent.push(request);
	return Promise.resolve(new Response(JSON.stringify(answers[request])));
});
const settled = () => Promise.all(store.dispatch(serverApi.util.getRunningQueriesThunk()));

afterEach(() => {
	sent.length = 0;
	store.dispatch(serverApi.util.resetApiState());
});

test('saving a region shows its new name and keeps its activity terms, which the answer leaves out', async () => {
	const region = { worldId: 1, regionId: 2 };
	const fields: RegionFields = { name: 'Old Chapel', slug: 'chapel', description: '', assistantContextPrompt: '', npcContextPrompt: '', settings: { theme: 'default' } };
	await store.dispatch(regionsApi.endpoints.region.initiate(region));

	await store.dispatch(regionsApi.endpoints.saveRegion.initiate({ ...region, fields, environment: null }));

	const { data } = regionsApi.endpoints.region.select(region)(store.getState());
	assert.partialDeepStrictEqual(data, { name: 'Old Chapel', activityTerms: [{ objectId: 'altar', vendorResidentId: 5 }] });
});

test('deleting a world whose page is open reads the list again and leaves the deleted world alone', async () => {
	await Promise.all([store.dispatch(worldsApi.endpoints.worlds.initiate()), store.dispatch(worldsApi.endpoints.world.initiate(1))]);
	sent.length = 0;

	await store.dispatch(worldsApi.endpoints.deleteWorld.initiate(1));
	await settled();

	assert.deepEqual(sent, ['DELETE /worlds/1', 'GET /worlds']);
});
