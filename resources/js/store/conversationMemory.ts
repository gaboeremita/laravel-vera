import { route } from 'ziggy-js';
import type { ConversationOfAssistant } from '../types/chat.ts';
import type { RequestMessages } from './requestServer.ts';
import { serverApi } from './serverApi.ts';
import { toastShown } from './toasts.ts';

interface SavedMemory {
	long_term_memory: string | null;
	auto_summarize_enabled: boolean;
}

/** A conversation's long-term memory, and how many messages it doesn't cover yet. It can't be changed while it `is_summarizing`. */
export interface ConversationMemory extends SavedMemory {
	pending_count: number;
	is_summarizing: boolean;
}

interface ChangedMemory extends ConversationOfAssistant {
	changes: Partial<SavedMemory>;
	messages: RequestMessages;
}

interface SummaryRequest extends ConversationOfAssistant {
	mode: 'since_last' | 'full';
}

interface SummaryAnswer {
	queued: boolean;
	already_summarizing?: boolean;
}

const memoryUrl = (action: 'show' | 'update' | 'summarize' | 'unlock', { assistantId, conversationId }: ConversationOfAssistant) => route(`memory.${action}`, { assistant: assistantId, conversation: conversationId });

function summaryToast({ queued, already_summarizing: isAlreadySummarizing }: SummaryAnswer) {
	if (queued) return toastShown('Summarizing in the background — this may take a moment to appear', 'success');
	return isAlreadySummarizing ? toastShown('Already summarizing in the background', 'error') : toastShown('Nothing new to summarize', 'success');
}

const memoryApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		conversationMemory: build.query<ConversationMemory, ConversationOfAssistant>({
			query: (conversation) => memoryUrl('show', conversation),
			onQueryStarted: async (_conversation, request) => {
				const wasSummarizing = request.getCacheEntry().data?.is_summarizing;
				const read = await request.queryFulfilled.catch(() => null);
				if (wasSummarizing && read && !read.data.is_summarizing) request.dispatch(toastShown('Memory summarized', 'success'));
			},
		}),
		/** Changes the text or the setting. The server refuses while a summary is being written, which can start on its own. */
		updateMemory: build.mutation<SavedMemory, ChangedMemory>({
			query: ({ changes, messages, ...conversation }) => ({ url: memoryUrl('update', conversation), method: 'PUT', body: changes, ...messages }),
			onQueryStarted: async ({ assistantId, conversationId }, { dispatch, queryFulfilled }) => {
				const change = (changes: Partial<ConversationMemory>) => dispatch(memoryApi.util.updateQueryData('conversationMemory', { assistantId, conversationId }, (memory) => { Object.assign(memory, changes); }));
				try {
					change((await queryFulfilled).data);
				} catch (failed) {
					if ((failed as { error?: { status?: unknown } }).error?.status === 409) change({ is_summarizing: true });
				}
			},
		}),
		summarizeMemory: build.mutation<SummaryAnswer, SummaryRequest>({
			query: ({ mode, ...conversation }) => ({ url: memoryUrl('summarize', conversation), method: 'POST', body: { mode }, failure: 'Failed to queue summarization' }),
			onQueryStarted: async ({ assistantId, conversationId }, { dispatch, queryFulfilled }) => {
				const answered = await queryFulfilled.catch(() => null);
				if (!answered) return;
				dispatch(summaryToast(answered.data));
				if (answered.data.queued || answered.data.already_summarizing) {
					dispatch(memoryApi.util.updateQueryData('conversationMemory', { assistantId, conversationId }, (memory) => { memory.is_summarizing = true; }));
				}
			},
		}),
		/** Lets the memory be changed again when its summary got stuck. */
		unlockMemory: build.mutation<Pick<SavedMemory, 'long_term_memory'>, ConversationOfAssistant>({
			query: (conversation) => ({ url: memoryUrl('unlock', conversation), method: 'POST', success: 'Lock cleared', failure: 'Failed to clear lock' }),
			onQueryStarted: async (conversation, { dispatch, queryFulfilled }) => {
				const unlocked = await queryFulfilled.catch(() => null);
				if (unlocked) dispatch(memoryApi.util.updateQueryData('conversationMemory', conversation, (memory) => { Object.assign(memory, unlocked.data, { is_summarizing: false }); }));
			},
		}),
	}),
});

export const { useConversationMemoryQuery, useUpdateMemoryMutation, useSummarizeMemoryMutation, useUnlockMemoryMutation } = memoryApi;
