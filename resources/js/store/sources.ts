import { route } from 'ziggy-js';
import type { ConversationOfAssistant } from '../types/chat.ts';
import { serverApi } from './serverApi.ts';

/** What a program asked for, and how many rows it got or why it got none. */
export interface ProgramRequest {
	function: string;
	arguments: Record<string, unknown>;
	rows?: number;
	error?: string;
}

/** Something an assistant read, as they read it. */
interface Source {
	id: string;
	name: string;
	request: Record<string, unknown>;
	contents: unknown[];
	document: string | null;
	programRequests: ProgramRequest[];
	passage: string | null;
}

interface SourceOfConversation extends ConversationOfAssistant {
	sourceId: string;
}

export const { useSourceQuery } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** What an assistant was given under an id, or null for an id nothing was given under. */
		source: build.query<Source | null, SourceOfConversation>({
			queryFn: async ({ assistantId, conversationId, sourceId }, _api, _options, request) => {
				const { data, error } = await request(route('conversations.sources.show', { assistant: assistantId, conversation: conversationId, source: sourceId }));
				if (error) return error.status === 404 ? { data: null } : { error };
				return { data: data as Source };
			},
		}),
	}),
});
