import { useMemo } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';

/** Opens what an assistant was given in a conversation. `loadSource` gives null for an id nothing was given under. */
export default function useSources(assistantId, conversationId, addToast) {
	return useMemo(() => ({
		loadSource: async (sourceId) => {
			const response = await api.get(route('conversations.sources.show', { assistant: assistantId, conversation: conversationId, source: sourceId }));
			return response.status === 404 ? null : readJson(response);
		},
		addToast,
	}), [assistantId, conversationId, addToast]);
}
