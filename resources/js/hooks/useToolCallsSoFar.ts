import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import type { ToolCall } from '../types/chat.ts';
import { api, readJson } from '../utils/api.ts';

const POLL_INTERVAL_MS = 2000;
const NO_CALLS: ToolCall[] = [];

/** The tools an assistant has called for the reply they are writing, the running one last. Empty while they aren't writing. */
export default function useToolCallsSoFar(assistantId: number | string, conversationId: number | string, isWriting: boolean): ToolCall[] {
	const [toolCalls, setToolCalls] = useState(NO_CALLS);
	const [wasWriting, setWasWriting] = useState(isWriting);
	if (isWriting !== wasWriting) {
		setWasWriting(isWriting);
		setToolCalls(NO_CALLS);
	}

	useEffect(() => {
		if (!isWriting) return undefined;

		let cancelled = false;
		const poll = async () => {
			try {
				const progress = await readJson<{ toolCalls: ToolCall[] }>(await api.get(route('conversations.agent-progress', { assistant: assistantId, conversation: conversationId })));
				if (!cancelled) setToolCalls(progress.toolCalls);
			} catch (error) {
				console.error('[useToolCallsSoFar] poll failed', error);
			}
		};

		void poll();
		const interval = setInterval(() => void poll(), POLL_INTERVAL_MS);

		return () => {
			cancelled = true;
			clearInterval(interval);
		};
	}, [isWriting, assistantId, conversationId]);

	return toolCalls;
}
