import { skipToken } from '@reduxjs/toolkit/query/react';
import { useMemo } from 'react';
import type { ChatMessage } from '../types/chat.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { mcpActionsApi, useAnswerMcpActionMutation, useMcpActionsQuery } from '../store/mcpActions.ts';
import { mcpActionKey, requestedMcpActions } from '../utils/mcpActions.ts';
import type { McpAction, McpActionRequest } from '../utils/mcpActions.ts';

interface McpActionsOptions {
	assistantId: number;
	messages: ChatMessage[];
	onAnswered: (line: string) => void;
}

export interface McpActions {
	assistantId: number;
	actions: Record<string, McpAction>;
	answer: (request: McpActionRequest, accept: boolean) => Promise<void>;
	answeringKey: string | null;
	isAnswering: boolean;
	isLatestLoaded: boolean;
}

const NONE_LOADED: Record<string, McpAction> = {};

/**
 * What the assistant asked MCP servers to do in these messages, and the user's
 * answers. `onAnswered(line)` gets the line that tells the assistant how it went.
 */
export default function useMcpActions({ assistantId, messages, onAnswered }: McpActionsOptions): McpActions {
	const dispatch = useAppDispatch();
	const requested = useMemo(() => messages.flatMap(({ toolCalls }) => requestedMcpActions(toolCalls)), [messages]);
	const asked = { assistantId, requested };
	const { data: actions = NONE_LOADED, refetch } = useMcpActionsQuery(requested.length > 0 ? asked : skipToken);
	const [sendAnswer, { isLoading: isAnswering, originalArgs }] = useAnswerMcpActionMutation();

	const answer = async (request: McpActionRequest, accept: boolean) => {
		const key = mcpActionKey(request);
		const shown = actions[key];
		if (!shown || !('status' in shown)) return;
		const { data: answered } = await sendAnswer({ ...request, assistantId, version: shown.version, accept });
		if (!answered) {
			await refetch();
			return;
		}
		dispatch(mcpActionsApi.util.updateQueryData('mcpActions', asked, (current) => { current[key] = answered.action; }));
		if (answered.line) onAnswered(answered.line);
	};

	const isLatestLoaded = requestedMcpActions(messages.at(-1)?.toolCalls).every((request) => actions[mcpActionKey(request)]);

	return { assistantId, actions, answer, answeringKey: isAnswering && originalArgs ? mcpActionKey(originalArgs) : null, isAnswering, isLatestLoaded };
}
