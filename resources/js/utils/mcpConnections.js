import { route } from 'ziggy-js';
import { api, readJson } from './api.js';

/** The ids of the user's MCP servers the assistant is connected to. */
export async function loadConnectedMcpServerIds(assistantId) {
	return readJson(await api.get(route('assistants.mcp-servers.index', { assistant: assistantId })));
}

/** Connects the assistant to the server, which creates the assistant there, or disconnects it. */
export async function setMcpConnection(assistantId, mcpServerId, connected) {
	const params = { assistant: assistantId, mcpServer: mcpServerId };
	await readJson(connected
		? await api.put(route('assistants.mcp-servers.update', params))
		: await api.delete(route('assistants.mcp-servers.destroy', params)));
}

/**
 * Connects and disconnects the assistant until it is connected to exactly the
 * wanted servers. Returns the ids it ends up connected to and the first error.
 */
export async function syncMcpConnections(assistantId, savedIds, wantedIds) {
	const connected = new Set(savedIds);
	let failure = null;
	const changes = [
		...wantedIds.filter((id) => !connected.has(id)).map((id) => [id, true]),
		...savedIds.filter((id) => !wantedIds.includes(id)).map((id) => [id, false]),
	];
	for (const [id, connect] of changes) {
		try {
			await setMcpConnection(assistantId, id, connect);
			if (connect) connected.add(id);
			else connected.delete(id);
		} catch (error) {
			failure ??= error;
		}
	}
	return { ids: [...connected], failure };
}
