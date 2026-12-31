import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { serverApi } from '../../resources/js/store/serverApi.ts';
import { store } from '../../resources/js/store/store.ts';
import type { ServerRequest } from '../../resources/js/utils/api.ts';

interface Archive {
	id: number;
	name: string;
}

const { endpoints } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		archive: build.query<Archive, number>({ query: (id) => `/archives/${id}` }),
		change: build.mutation<Archive, ServerRequest>({ query: (request) => request }),
	}),
});

const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const server = mock.method(globalThis, 'fetch', () => respond({ id: 4, name: 'Notes' }));

beforeEach(() => server.mock.resetCalls());

afterEach(() => {
	store.dispatch(serverApi.util.resetApiState());
});

test('two components that ask for the same data share one request', async () => {
	const [first, second] = await Promise.all([store.dispatch(endpoints.archive.initiate(4)), store.dispatch(endpoints.archive.initiate(4))]);

	assert.deepEqual(first.data, { id: 4, name: 'Notes' });
	assert.deepEqual(second.data, first.data);
	assert.equal(server.mock.callCount(), 1);
});

test('a change sends its body as JSON, and a form as it is', async () => {
	const form = new FormData();
	await store.dispatch(endpoints.change.initiate({ url: '/archives/4', method: 'PATCH', body: { name: 'Diary' } }));
	await store.dispatch(endpoints.change.initiate({ url: '/archives', method: 'POST', body: form }));

	const sent = server.mock.calls.map(({ arguments: [url, options] }: { arguments: unknown[] }) => ({ url, ...options as RequestInit }));
	assert.partialDeepStrictEqual(sent, [{ url: '/archives/4', method: 'PATCH', body: '{"name":"Diary"}' }, { url: '/archives', method: 'POST' }]);
	assert.equal(sent[1]?.body, form);
});

test('a refused request gives the server reason, its status and the fields it is about', async () => {
	const errors = { name: ['The name field is required.'] };
	server.mock.mockImplementationOnce(() => respond({ message: 'Invalid', errors }, 422));

	const { error } = await store.dispatch(endpoints.archive.initiate(4));

	assert.deepEqual(error, { status: 422, message: 'The name field is required.', errors });
});
