import { route } from 'ziggy-js';
import type { ToolCall } from '../types/chat.ts';
import { api, readJson } from './api.ts';
import type { ChangedRow, ChangeRequest } from './changeRequests.ts';
import { failureReason } from './reportChange.ts';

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

function groupByServer(requested: McpActionRequest[]) {
	return Object.entries(Object.groupBy(requested, ({ mcpServerId }) => mcpServerId));
}

/**
 * The requested actions as their servers have them now, by key, with one call
 * to each server. One that can't be read has only an `error`.
 */
export async function loadMcpActions(assistantId: number | string, requested: McpActionRequest[]): Promise<Record<string, McpAction>> {
	const loaded = await Promise.all(groupByServer(requested).map(async ([mcpServer, ofServer = []]): Promise<[string, McpAction][]> => {
		const ids = ofServer.map(({ id }) => id);
		try {
			const actions = await readJson<ChangeRequest[]>(await api.get(route('assistants.mcp-servers.actions.index', { assistant: assistantId, mcpServer, ids })));
			return ofServer.map((request) => [mcpActionKey(request), actions.find(({ id }) => id === request.id) ?? { error: 'The server no longer has this request.' }]);
		} catch (error) {
			return ofServer.map((request) => [mcpActionKey(request), { error: failureReason(error, 'This request could not be loaded.') }]);
		}
	}));
	return Object.fromEntries(loaded.flat());
}

/** Some of the rows an action changes, before and after, from the offset on. */
export async function loadMcpActionRows(assistantId: number | string, { id, mcpServerId }: McpActionRequest, offset: number): Promise<ChangedRow[]> {
	return readJson(await api.get(route('assistants.mcp-servers.actions.rows', { assistant: assistantId, mcpServer: mcpServerId, action: id, offset })));
}

/**
 * Approves or denies the version of an action the user is looking at. Returns
 * the action after it, and the line that tells the assistant how it went.
 */
export async function answerMcpAction(assistantId: number | string, { id, mcpServerId }: McpActionRequest, version: string, accept: boolean): Promise<{ action: ChangeRequest; line: string | null }> {
	return readJson(await api.post(route('assistants.mcp-servers.actions.answer', { assistant: assistantId, mcpServer: mcpServerId, action: id }), { accept, version }));
}
