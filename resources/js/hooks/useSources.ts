import { useMemo } from 'react';
import { route } from 'ziggy-js';
import type { Source, Sources } from '../contexts/sources.ts';
import { api, readJson } from '../utils/api.ts';
import type { AddToast } from './useToast.ts';

/** Opens what an assistant was given in a conversation. `loadSource` gives null for an id nothing was given under. */
export default function useSources(assistantId: number | string, conversationId: number | string, addToast: AddToast): Sources {
	return useMemo(() => ({
		loadSource: async (sourceId) => {
			const response = await api.get(route('conversations.sources.show', { assistant: assistantId, conversation: conversationId, source: sourceId }));
			return response.status === 404 ? null : readJson<Source>(response);
		},
		addToast,
	}), [assistantId, conversationId, addToast]);
}
