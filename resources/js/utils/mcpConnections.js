import { route } from 'ziggy-js';
import { api, readJson } from './api.js';

/** The connection of an assistant to a server it isn't connected to, as the forms edit it. */
export const NOT_WANTED = { wanted: false, roleIds: null };

/**
 * The assistant's connections as the forms edit them, keyed by server id.
 * `roleIds` is null until the roles are changed, so saving leaves the roles of
 * the others as they are.
 */
export async function loadMcpConnections(assistantId) {
	const serverIds = await readJson(await api.get(route('assistants.mcp-servers.index', { assistant: assistantId })));
	return Object.fromEntries(serverIds.map((serverId) => [serverId, { wanted: true, roleIds: null }]));
}

/** Where to ask a server for its roles: its saved URL and token, or the ones in the form when `isConnected` is false. */
export function mcpServerAddress({ id = null, name, url, token }, isConnected) {
	return isConnected ? { mcpServerId: id } : { mcpServerId: id, name: name || null, url: url || null, token: token || null };
}

/** The roles the server gives its assistants, by id and name. */
export async function loadMcpServerRoles(address) {
	return readJson(await api.post(route('mcp-servers.roles.load'), address));
}

/** What is inside one group of a role's permissions, or its outermost groups without a key. */
export async function loadMcpRolePermissions(address, roleId, groupKey = null) {
	return readJson(await api.post(route('mcp-servers.roles.permissions.load', { role: roleId }), { ...address, group: groupKey }));
}

/** The ids of the roles the assistant has on a server it is connected to. */
export async function loadAssistantMcpRoleIds(assistantId, mcpServerId) {
	return (await readJson(await api.get(route('assistants.mcp-servers.show', { assistant: assistantId, mcpServer: mcpServerId })))).roleIds;
}

/**
 * Connects the assistant to the server with the roles, which creates the
 * assistant there or replaces the roles it has. No roles disconnects it.
 */
export async function setMcpConnection(assistantId, mcpServerId, roleIds) {
	const params = { assistant: assistantId, mcpServer: mcpServerId };
	await readJson(roleIds
		? await api.put(route('assistants.mcp-servers.update', params), { roleIds })
		: await api.delete(route('assistants.mcp-servers.destroy', params)));
}

/** Whether a server the assistant isn't connected to yet is wanted without a role picked. */
export function hasConnectionWithoutRoles(connections, connectedIds = []) {
	return Object.entries(connections).some(([serverId, { wanted, roleIds }]) => wanted
		&& (roleIds?.length === 0 || (roleIds === null && !connectedIds.includes(Number(serverId)))));
}

/**
 * Connects, gives roles to and disconnects the assistant until it has exactly
 * the wanted connections. A connection whose roles weren't changed keeps
 * its roles. Returns the ids it ends up connected to and the first error.
 */
export async function syncMcpConnections(assistantId, connectedIds, connections) {
	const connected = new Set(connectedIds);
	let failure = null;
	const changes = [
		...Object.entries(connections)
			.filter(([, { wanted, roleIds }]) => wanted && roleIds?.length > 0)
			.map(([serverId, { roleIds }]) => [Number(serverId), roleIds]),
		...connectedIds.filter((serverId) => !connections[serverId]?.wanted).map((serverId) => [serverId, null]),
	];
	for (const [serverId, roleIds] of changes) {
		try {
			await setMcpConnection(assistantId, serverId, roleIds);
			if (roleIds) connected.add(serverId);
			else connected.delete(serverId);
		} catch (error) {
			failure ??= error;
		}
	}
	return { ids: [...connected], failure };
}
