import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types/chat.ts';
import { answerMcpAction, loadMcpActions, mcpActionKey, requestedMcpActions } from '../utils/mcpActions.ts';
import type { McpAction, McpActionRequest } from '../utils/mcpActions.ts';
import { failureReason } from '../utils/reportChange.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

interface McpActionsOptions {
	assistantId: number | string;
	messages: ChatMessage[];
	onAnswered: (line: string) => void;
}

export interface McpActions {
	assistantId: number | string;
	actions: Record<string, McpAction>;
	answer: (request: McpActionRequest, accept: boolean) => Promise<void>;
	answeringKey: string | null;
	isAnswering: boolean;
	isLatestLoaded: boolean;
}

/**
 * What the assistant asked MCP servers to do in these messages, and the user's
 * answers. `onAnswered(line)` gets the line that tells the assistant how it went.
 */
export default function useMcpActions({ assistantId, messages, onAnswered }: McpActionsOptions): McpActions {
	const dispatch = useAppDispatch();
	const [actions, setActions] = useState<Record<string, McpAction>>({});
	const [answeringKey, setAnsweringKey] = useState<string | null>(null);
	const askedFor = useRef(new Set<string>());

	const load = useCallback(async (requested: McpActionRequest[]) => {
		const loaded = await loadMcpActions(assistantId, requested);
		setActions((current) => ({ ...current, ...loaded }));
	}, [assistantId]);

	useEffect(() => {
		const unread = messages.flatMap(({ toolCalls }) => requestedMcpActions(toolCalls)).filter((request) => !askedFor.current.has(mcpActionKey(request)));
		if (unread.length === 0) return;
		unread.forEach((request) => askedFor.current.add(mcpActionKey(request)));
		void load(unread);
	}, [load, messages]);

	const answer = async (request: McpActionRequest, accept: boolean) => {
		const key = mcpActionKey(request);
		const shown = actions[key];
		if (!shown || !('status' in shown)) return;
		setAnsweringKey(key);
		try {
			const { action, line } = await answerMcpAction(assistantId, request, shown.version, accept);
			setActions((current) => ({ ...current, [key]: action }));
			if (line) onAnswered(line);
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Unable to send your answer'), 'error'));
			await load([request]);
		} finally {
			setAnsweringKey(null);
		}
	};

	const isLatestLoaded = requestedMcpActions(messages.at(-1)?.toolCalls).every((request) => actions[mcpActionKey(request)]);

	return { assistantId, actions, answer, answeringKey, isAnswering: answeringKey !== null, isLatestLoaded };
}
