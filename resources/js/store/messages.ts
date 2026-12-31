import { route } from 'ziggy-js';
import type { ChatMessage, ConversationOfAssistant, ReportExport, ToolCall } from '../types/chat.ts';
import { attachReportExport } from '../utils/chatMessages.ts';
import type { ChatReply, StoredMessage } from '../utils/chatMessages.ts';
import { failureReason } from '../utils/failureReason.ts';
import type { ServerError } from './requestServer.ts';
import { serverApi } from './serverApi.ts';
import type { AppDispatch, RootState } from './store.ts';
import { residentParams } from './world/sessions.ts';
import type { ResidentOfSession } from './world/sessions.ts';
import { toastShown } from './toasts.ts';
import { messageSettled } from './waitingMessages.ts';

interface MessagePage {
	messages: StoredMessage[];
	has_more: boolean;
}

/** The messages read from the server, oldest first, and the ones `added` since then, as the chat shows them. */
interface ConversationMessages {
	stored: StoredMessage[];
	added: ChatMessage[];
	hasMore: boolean;
}

/** A page of messages that ends before the given one, or the newest page. */
interface PageOfConversation extends ConversationOfAssistant {
	before?: StoredMessage['id'];
	failure: string;
}

/** A message to an assistant. One to a resident has the `resident`, and in `context` what the server needs to know about the world. */
interface NewMessage extends ConversationOfAssistant {
	message: { content: string; images?: string[] };
	voiceMode: boolean;
	resident?: ResidentOfSession;
	context?: object;
}

interface SettledMessage {
	sentAt: number;
	added: ChatMessage[];
	reportExport?: ReportExport | null;
}

const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 2000;
const TIMEOUT_REASONS = ['timeout', 'execution time', '502', '504'];

const TIMEOUT_STATUSES = [502, 504];

/** Whether the server took too long. A proxy that gave up on it answers with a status and no reason. */
const isTimeout = ({ status, message }: ServerError) => (message === ''
	? status !== null && TIMEOUT_STATUSES.includes(status)
	: TIMEOUT_REASONS.some((reason) => message.toLowerCase().includes(reason)));

const messagesUrl = ({ assistantId, conversationId, before }: ConversationOfAssistant & Pick<PageOfConversation, 'before'>) => route('conversations.show', { assistant: assistantId, conversation: conversationId, before });

const sendUrl = ({ assistantId, conversationId, resident }: NewMessage) => (resident
	? route('worlds.sessions.residents.chat.messages.store', residentParams(resident))
	: route('conversations.sendMessage', { assistant: assistantId, conversation: conversationId }));

export const messagesApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		messages: build.query<ConversationMessages, ConversationOfAssistant>({
			query: (conversation) => messagesUrl(conversation),
			transformResponse: ({ messages, has_more: hasMore }: MessagePage) => ({ stored: messages, added: [], hasMore }),
			// The server answers with the newest page, and the older ones that were loaded stay before it.
			merge: (shown, newest) => {
				const [first] = newest.stored;
				const olderCount = first ? shown.stored.findIndex(({ id }) => id === first.id) : 0;
				if (olderCount < 1) return newest;
				shown.stored.splice(olderCount, shown.stored.length, ...newest.stored);
				shown.added = [];
				return undefined;
			},
		}),
		messagePage: build.query<MessagePage, PageOfConversation>({
			query: ({ failure, ...page }) => ({ url: messagesUrl(page), failure }),
			keepUnusedDataFor: 0,
		}),
		/** Sends a message, again when the server takes too long to answer. Every attempt has the same id, so the server answers it once. */
		sendMessage: build.mutation<ChatReply, NewMessage>({
			queryFn: async (sent, { dispatch }, _options, request) => {
				const { message, voiceMode, context } = sent;
				const body = { requestId: crypto.randomUUID(), message, ...(voiceMode && { voice_mode: true }), ...context };
				for (let attempt = 1; ; attempt++) {
					const { data, error } = await request({ url: sendUrl(sent), method: 'POST', body });
					if (!error) return { data: data as ChatReply };
					if (!isTimeout(error) || attempt === MAX_ATTEMPTS) {
						dispatch(toastShown(failureReason(error, 'Connection to The Bridge failed')));
						return { error };
					}
					dispatch(toastShown(`Signal interference. Retrying... (${attempt}/${MAX_ATTEMPTS})`));
					await new Promise((resolve) => { setTimeout(resolve, RETRY_AFTER_MS); });
				}
			},
		}),
		/** The tools called for the reply being written, the running one last. */
		toolCallsSoFar: build.query<ToolCall[], ConversationOfAssistant>({
			query: ({ assistantId, conversationId }) => route('conversations.agent-progress', { assistant: assistantId, conversation: conversationId }),
			transformResponse: ({ toolCalls }: { toolCalls: ToolCall[] }) => toolCalls,
			// The next reply starts without the calls of this one.
			keepUnusedDataFor: 0,
		}),
	}),
});

export const { useMessagesQuery, useLazyMessagePageQuery, useToolCallsSoFarQuery } = messagesApi;

/** Sends a message. Gives null when it failed. */
export const sendMessage = (sent: NewMessage) => async (dispatch: AppDispatch): Promise<ChatReply | null> => {
	const { data = null } = await dispatch(messagesApi.endpoints.sendMessage.initiate(sent, { track: false }));
	return data;
};

/** Puts older messages before the ones that are shown. */
export const olderMessagesRead = (conversation: ConversationOfAssistant, { messages, has_more: hasMore }: MessagePage) => (dispatch: AppDispatch): void => {
	dispatch(messagesApi.util.updateQueryData('messages', conversation, (shown) => {
		shown.stored.unshift(...messages);
		shown.hasMore = hasMore;
	}));
};

/** Adds messages after the ones that are shown, in place of any copy of them. */
export const messagesAdded = (conversation: ConversationOfAssistant, added: ChatMessage[]) => (dispatch: AppDispatch): void => {
	const isAdded = ({ id }: Pick<ChatMessage, 'id'>) => added.some((message) => message.id === id);
	dispatch(messagesApi.util.updateQueryData('messages', conversation, (shown) => {
		shown.stored = shown.stored.filter((message) => !isAdded(message));
		shown.added = [...shown.added.filter((message) => !isAdded(message)), ...added];
	}));
};

/**
 * Ends the wait for a reply and adds what came of the message. The server
 * keeps a message as soon as it arrives, so a copy of the conversation read
 * after that already has it, and is read again. If that fails, only what
 * answers the message is added.
 */
export const replySettled = (conversation: ConversationOfAssistant, { sentAt, added, reportExport }: SettledMessage) => async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
	const { messages } = messagesApi.endpoints;
	await dispatch(messagesApi.util.getRunningQueryThunk('messages', conversation));
	const { fulfilledTimeStamp: readAt = 0 } = messages.select(conversation)(getState());
	let missing = added;
	if (readAt > sentAt) {
		const { isError } = await dispatch(messages.initiate(conversation, { subscribe: false, forceRefetch: true }));
		missing = isError ? added.filter(({ role }) => role !== 'user') : [];
	}
	dispatch(messagesAdded(conversation, missing));
	dispatch(messagesApi.util.updateQueryData('messages', conversation, (shown) => {
		shown.stored = attachReportExport(shown.stored, reportExport);
		shown.added = attachReportExport(shown.added, reportExport);
	}));
	dispatch(messageSettled(conversation.conversationId));
};
