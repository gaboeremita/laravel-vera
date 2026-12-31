import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { sendMessage } from '../../resources/js/store/messages.ts';
import { savedChatsApi } from '../../resources/js/store/savedChats.ts';
import type { SavedChatList } from '../../resources/js/store/savedChats.ts';
import { serverApi } from '../../resources/js/store/serverApi.ts';
import { store } from '../../resources/js/store/store.ts';

const uris = { 'conversations.index': 'chats/{assistant}', 'conversations.store': 'chats/{assistant}', 'conversations.update': 'chats/{assistant}/{conversation}', 'conversations.sendMessage': 'chats/{assistant}/{conversation}/messages' };
Object.assign(globalThis, { Ziggy: { url: 'http://vera.test', port: null, defaults: {}, routes: Object.fromEntries(Object.entries(uris).map(([name, uri]) => [name, { uri, methods: ['GET', 'HEAD', 'POST', 'PATCH'] }])) } });

const list: SavedChatList = { kind: 'conversation', ownerId: 1 };
const { savedChats, createSavedChat, renameSavedChat } = savedChatsApi.endpoints;
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const titles = () => savedChats.select(list)(store.getState()).data?.map(({ title }) => title);
const readsSettled = () => Promise.all(store.dispatch(serverApi.util.getRunningQueriesThunk()));

mock.method(console, 'error', () => {});
let answerRequest: (url: string, request: RequestInit) => Promise<Response>;
mock.method(globalThis, 'fetch', (url: string, request: RequestInit = {}) => answerRequest(url, request));

afterEach(() => {
	store.dispatch(serverApi.util.resetApiState());
});

test('a new chat is listed while another one waits for its reply', async () => {
	const saved = [{ id: 1, title: 'First' }];
	const { promise: reply, resolve: answer } = Promise.withResolvers<Response>();
	answerRequest = (url, { method = 'GET' }) => {
		if (url.endsWith('/messages')) return reply;
		if (method === 'POST') saved.push({ id: 2, title: 'Second' });
		return Promise.resolve(respond(method === 'POST' ? saved.at(-1) : saved));
	};
	await store.dispatch(savedChats.initiate(list));
	const sent = store.dispatch(sendMessage({ assistantId: 1, conversationId: 1, message: { content: 'Hello' }, voiceMode: false }));

	await store.dispatch(createSavedChat.initiate(list));
	await readsSettled();

	assert.deepEqual(titles(), ['First', 'Second']);
	answer(respond({ response: 'Hi' }));
	await sent;
});

test('a rename the server refuses leaves the newer one that it saved', async () => {
	let title = 'Original';
	const { promise: refusal, resolve: refuse } = Promise.withResolvers<Response>();
	answerRequest = (_url, { method = 'GET', body }) => {
		if (method === 'GET') return Promise.resolve(respond([{ id: 1, title }]));
		const wanted = (JSON.parse(body as string) as { title: string }).title;
		if (wanted === 'Refused') return refusal;
		title = wanted;
		return Promise.resolve(respond({}));
	};
	await store.dispatch(savedChats.initiate(list));

	const refused = store.dispatch(renameSavedChat.initiate({ ...list, id: 1, title: 'Refused' }));
	await store.dispatch(renameSavedChat.initiate({ ...list, id: 1, title: 'Newer' }));
	refuse(respond({ message: 'Too long' }, 422));
	await refused;
	await readsSettled();

	assert.deepEqual(titles(), ['Newer']);
});
