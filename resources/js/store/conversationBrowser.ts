import { route } from 'ziggy-js';
import type { ConversationSummary, ConversationTranscript } from '../types/chat.ts';
import { serverApi } from './serverApi.ts';

/** Every conversation the user can see: their own chats and the ones their assistants have with each other. */
export const { useAllConversationsQuery, useTranscriptQuery } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		allConversations: build.query<ConversationSummary[], void>({
			query: () => ({ url: route('conversation-browser.index'), failure: 'Could not load the conversations' }),
			transformResponse: ({ data }: { data: ConversationSummary[] }) => data,
			providesTags: ['SavedChat'],
		}),
		transcript: build.query<ConversationTranscript, number>({
			query: (conversation) => ({ url: route('conversation-browser.show', { conversation }), failure: 'Could not load the conversation' }),
			transformResponse: ({ data }: { data: ConversationTranscript }) => data,
			providesTags: ['SavedChat'],
		}),
	}),
});
