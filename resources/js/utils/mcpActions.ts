import type { ToolCall } from '../types/chat.ts';
import type { ChangeRequest } from './changeRequests.ts';

/** Where an action waits for the user's approval. */
export interface McpActionRequest {
	id: string;
	mcpServerId: number;
}

/** An action as its server has it now, or why it can't be read. */
export type McpAction = ChangeRequest | { error: string };

/** What a message's tools asked an MCP server to do, each waiting there for the user's approval. */
export function requestedMcpActions(toolCalls: ToolCall[] | null | undefined): McpActionRequest[] {
	return (toolCalls ?? []).flatMap((call) => call.result?.mcpAction ?? []);
}

export const mcpActionKey = ({ id, mcpServerId }: McpActionRequest): string => `${mcpServerId}:${id}`;
