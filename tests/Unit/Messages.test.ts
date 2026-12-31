import assert from 'node:assert/strict';
import { afterEach, mock, test } from 'node:test';
import { messagesApi, olderMessagesRead, replySettled, sendMessage } from '../../resources/js/store/messages.ts';
import { serverApi } from '../../resources/js/store/serverApi.ts';
import { store } from '../../resources/js/store/store.ts';
import { messageSent } from '../../resources/js/store/waitingMessages.ts';
import type { ChatMessage } from '../../resources/js/types/chat.ts';
import { fromPartial } from './fromPartial.ts';

const uris = { 'conversations.show': 'chats/{assistant}/{conversation}', 'conversations.sendMessage': 'chats/{assistant}/{conversation}' };
Object.assign(globalThis, { Ziggy: { url: 'http://vera.test', port: null, defaults: {}, routes: Object.fromEntries(Object.entries(uris).map(([name, uri]) => [name, { uri, methods: ['GET', 'HEAD', 'POST'] }])) } });

const conversation = { assistantId: 1, conversationId: 7 };
const question: ChatMessage = { id: 'temp-1', role: 'user', content: 'Hello' };
const reply: ChatMessage = { id: 'temp-2', role: 'assistant', content: 'Hi' };
const server = mock.method(globalThis, 'fetch');
const respond = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

const readConversation = (...contents: string[]) => {
	server.mock.mockImplementation(() => respond({ messages: contents.map((content, index) => ({ id: index + 1, role: 'user', content })), has_more: false }));
	return store.dispatch(messagesApi.endpoints.messages.initiate(conversation, { forceRefetch: true }));
};
const send = (sentAt: number) => store.dispatch(messageSent({ conversationId: 7, message: question, sentAt }));
const shownTexts = () => {
	const { stored = [], added = [] } = messagesApi.endpoints.messages.select(conversation)(store.getState()).data ?? {};
	return [...stored, ...added].map(({ content }) => content);
};

afterEach(() => {
	mock.timers.reset();
	store.dispatch(serverApi.util.resetApiState());
});

test('a reply is added after the message it answers, and the message no longer waits', async () => {
	await readConversation('Earlier');
	const sentAt = Date.now() + 1;
	send(sentAt);

	await store.dispatch(replySettled(conversation, { sentAt, added: [question, reply] }));

	assert.deepEqual(shownTexts(), ['Earlier', 'Hello', 'Hi']);
	assert.deepEqual(store.getState().waitingMessages, {});
});

test('a conversation opened again while its reply was written shows each message once', async () => {
	const sentAt = Date.now() - 1;
	send(sentAt);
	await readConversation('Earlier', 'Hello');
	server.mock.mockImplementation(() => respond({ messages: ['Earlier', 'Hello', 'Hi'].map((content, id) => ({ id, role: 'user', content })), has_more: false }));

	await store.dispatch(replySettled(conversation, { sentAt, added: [question, reply] }));

	assert.deepEqual(shownTexts(), ['Earlier', 'Hello', 'Hi']);
});

for (const { outcome, answer, expected } of [
	{ outcome: 'read again', answer: { messages: [{ id: 3, role: 'user', content: 'Hello' }, { id: 4, role: 'assistant', content: 'Hi' }], has_more: true }, expected: ['Oldest', 'Earlier', 'Hello', 'Hi'] },
	{ outcome: 'not readable', answer: null, expected: ['Oldest', 'Earlier', 'Hello', 'Hi'] },
]) {
	test(`a reply to a conversation opened again keeps the older messages and is shown when the conversation is ${outcome}`, async () => {
		mock.method(console, 'error', () => {});
		const sentAt = Date.now() - 1;
		send(sentAt);
		server.mock.mockImplementation(() => respond({ messages: [{ id: 2, role: 'user', content: 'Earlier' }, { id: 3, role: 'user', content: 'Hello' }], has_more: true }));
		await store.dispatch(messagesApi.endpoints.messages.initiate(conversation));
		store.dispatch(olderMessagesRead(conversation, { messages: [fromPartial({ id: 1, role: 'user', content: 'Oldest' })], has_more: false }));
		server.mock.mockImplementation(() => respond(answer, answer ? 200 : 500));

		await store.dispatch(replySettled(conversation, { sentAt, added: [question, reply] }));

		assert.deepEqual(shownTexts(), expected);
		assert.equal(messagesApi.endpoints.messages.select(conversation)(store.getState()).data?.hasMore, false);
	});
}

test('a message is sent again with the same id when the server takes too long', async () => {
	mock.timers.enable({ apis: ['setTimeout'] });
	mock.method(console, 'error', () => {});
	server.mock.resetCalls();
	server.mock.mockImplementation(() => respond({ message: 'Maximum execution time exceeded' }, 500));
	server.mock.mockImplementationOnce(() => Promise.resolve(new Response('<h1>504 Gateway Time-out</h1>', { status: 504 })));

	const sent = store.dispatch(sendMessage({ ...conversation, message: { content: 'Hello' }, voiceMode: false }));
	while (server.mock.callCount() < 3) {
		await new Promise((resolve) => { setImmediate(resolve); });
		mock.timers.tick(2000);
	}

	assert.equal(await sent, null);
	const ids = server.mock.calls.map(({ arguments: [, options] }) => (JSON.parse(options?.body as string) as { requestId: string }).requestId);
	assert.equal(ids.length, 3);
	assert.equal(new Set(ids).size, 1);
});
