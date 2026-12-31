import { route } from 'ziggy-js';
import type { ConversationOfAssistant } from '../types/chat.ts';
import type { Subagent, SubagentAnswer } from '../utils/subagents.ts';
import { serverApi } from './serverApi.ts';

/** The subagents a tool call started together. */
export interface RunOfConversation extends ConversationOfAssistant {
	run: string;
}

interface AnsweredSubagent extends RunOfConversation {
	subagentId: number;
	answer: SubagentAnswer;
}

export const subagentsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		subagents: build.query<Subagent[], RunOfConversation>({
			query: ({ assistantId, conversationId, run }) => ({ url: route('conversations.subagents.index', { assistant: assistantId, conversation: conversationId, run }), failure: 'Failed to load the subagents' }),
			providesTags: (_subagents, _error, { run }) => [{ type: 'Subagent', id: run }],
		}),
		/** Stops a subagent, or lets a paused one go on or finish with what it has. */
		answerSubagent: build.mutation<Subagent, AnsweredSubagent>({
			query: ({ assistantId, conversationId, subagentId, answer }) => ({
				url: route(`conversations.subagents.${answer}`, { assistant: assistantId, conversation: conversationId, subagent: subagentId }),
				method: 'POST',
				failure: `Failed to ${answer} the subagent`,
			}),
			onQueryStarted: async ({ assistantId, conversationId, run }, { dispatch, queryFulfilled }) => {
				const answered = await queryFulfilled.catch(() => null);
				if (!answered) return;
				dispatch(subagentsApi.util.updateQueryData('subagents', { assistantId, conversationId, run }, (subagents) => subagents.map((subagent) => (subagent.id === answered.data.id ? answered.data : subagent))));
			},
		}),
	}),
});

export const { useSubagentsQuery, useAnswerSubagentMutation } = subagentsApi;
