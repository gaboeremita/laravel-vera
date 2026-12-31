import { route } from 'ziggy-js';
import type { PromptSections } from '../utils/promptTree.ts';
import { serverApi } from './serverApi.ts';

interface PromptUpdate {
	assistantId: number;
	sections: PromptSections;
}

export const {
	usePromptQuery,
	useSavePromptMutation,
	useDeletePromptMutation,
	useMemoryPromptQuery,
	useSaveMemoryPromptMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		prompt: build.query<PromptSections | null, number>({
			query: (assistant) => ({ url: route('prompt.show', { assistant }), failure: 'Failed to load prompt' }),
			providesTags: ['Prompt'],
		}),
		savePrompt: build.mutation<PromptSections | null, PromptUpdate>({
			query: ({ assistantId, sections }) => ({ url: route('prompt.update', { assistant: assistantId }), method: 'PUT', body: { prompt: sections }, success: 'Prompt saved', failure: 'Failed to save prompt' }),
			invalidatesTags: ['Prompt'],
		}),
		deletePrompt: build.mutation<unknown, number>({
			query: (assistant) => ({ url: route('prompt.destroy', { assistant }), method: 'DELETE', success: 'Prompt deleted', failure: 'Failed to delete prompt' }),
			invalidatesTags: ['Prompt'],
		}),
		/** How the assistant is told to write the long-term memory of a conversation. */
		memoryPrompt: build.query<PromptSections | null, number>({
			query: (assistant) => ({ url: route('memory-prompt.show', { assistant }), failure: 'Failed to load memory prompt' }),
			providesTags: ['Prompt'],
		}),
		saveMemoryPrompt: build.mutation<unknown, PromptUpdate>({
			query: ({ assistantId, sections }) => ({ url: route('memory-prompt.update', { assistant: assistantId }), method: 'PUT', body: { memory_prompt: sections }, success: 'Prompt saved', failure: 'Failed to save prompt' }),
			invalidatesTags: ['Prompt'],
		}),
	}),
});
