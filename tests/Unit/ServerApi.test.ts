import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { serverApi } from '../../resources/js/store/serverApi.ts';
import { store } from '../../resources/js/store/store.ts';
import type { RequestMessages } from '../../resources/js/store/requestServer.ts';
import type { ServerRequest } from '../../resources/js/utils/api.ts';

interface Archive {
	id: number;
	name: string;
}

const { endpoints } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		archive: build.query<Archive, number>({ query: (id) => `/archives/${id}` }),
		announcedArchive: build.query<Archive, number>({ query: (id) => ({ url: `/archives/${id}`, failure: 'Failed to load the archive' }) }),
		change: build.mutation<Archive, ServerRequest & RequestMessages>({ query: (request) => request }),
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

	assert.deepEqual(error, { status: 422, message: 'The name field is required.', errors, retryIn: null });
	assert.deepEqual(store.getState().toasts, []);
});

test('a request with a failure message tells the user when it fails', async () => {
	server.mock.mockImplementationOnce(() => Promise.reject(new Error('')));

	await store.dispatch(endpoints.announcedArchive.initiate(4));

	assert.partialDeepStrictEqual(store.getState().toasts, [{ message: 'Failed to load the archive', type: 'error' }]);
});

test('a request with a success message tells the user how it went, from the answer if it needs it', async () => {
	await store.dispatch(endpoints.change.initiate({ url: '/archives/4', method: 'PATCH', success: 'Archive saved', failure: 'Failed to save archive' }));
	await store.dispatch(endpoints.change.initiate({ url: '/archives', method: 'POST', success: ({ name }: Archive) => `${name} added` }));

	assert.partialDeepStrictEqual(store.getState().toasts.slice(-2), [{ message: 'Archive saved', type: 'success' }, { message: 'Notes added', type: 'success' }]);
});
