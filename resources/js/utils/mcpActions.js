import { route } from 'ziggy-js';
import { api, readJson } from './api.js';

/** What a message's tools asked an MCP server to do, each waiting there for the user's approval. */
export function requestedMcpActions(toolCalls) {
	return (toolCalls ?? []).flatMap((call) => call.result?.mcpAction ?? []);
}

export const mcpActionKey = ({ id, mcpServerId }) => `${mcpServerId}:${id}`;

function groupByServer(requested) {
	return Object.entries(Object.groupBy(requested, ({ mcpServerId }) => mcpServerId));
}

/**
 * The requested actions as their servers have them now, by key, with one call
 * to each server. One that can't be read has only an `error`.
 */
export async function loadMcpActions(assistantId, requested) {
	const loaded = await Promise.all(groupByServer(requested).map(async ([mcpServer, ofServer]) => {
		const ids = ofServer.map(({ id }) => id);
		try {
			const actions = await readJson(await api.get(route('assistants.mcp-servers.actions.index', { assistant: assistantId, mcpServer, ids })));
			return ofServer.map((request) => [mcpActionKey(request), actions.find(({ id }) => id === request.id) ?? { error: 'The server no longer has this request.' }]);
		} catch (error) {
			return ofServer.map((request) => [mcpActionKey(request), { error: error.message || 'This request could not be loaded.' }]);
		}
	}));
	return Object.fromEntries(loaded.flat());
}

/** Some of the rows an action changes, before and after, from the offset on. */
export async function loadMcpActionRows(assistantId, { id, mcpServerId }, offset) {
	return readJson(await api.get(route('assistants.mcp-servers.actions.rows', { assistant: assistantId, mcpServer: mcpServerId, action: id, offset })));
}

/**
 * Approves or denies the version of an action the user is looking at. Returns
 * the action after it, and the line that tells the assistant how it went.
 */
export async function answerMcpAction(assistantId, { id, mcpServerId }, version, accept) {
	return readJson(await api.post(route('assistants.mcp-servers.actions.answer', { assistant: assistantId, mcpServer: mcpServerId, action: id }), { accept, version }));
}
