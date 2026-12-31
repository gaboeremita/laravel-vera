import { route } from 'ziggy-js';
import { api, readJson } from './api.ts';

export type McpOffer = 'tools' | 'skills' | 'administration';

/** An assistant's connection to a server, as the forms edit it. See loadMcpConnections for what a missing or null value means. */
export interface McpConnection {
	wanted: boolean;
	roleIds: string[] | null;
	needsRoles?: boolean;
	tools?: string[];
	skills?: string[];
}

/** Connections by the id of their server. */
export type McpConnections = Record<number, McpConnection>;

/** A server as its form has it. One that isn't saved yet has no `id`. */
export interface McpServerForm {
	id?: number | null;
	name: string;
	url: string;
	token?: string;
}

export interface McpServerAddress {
	mcpServerId: number | null;
	name?: string | null;
	url?: string | null;
	token?: string | null;
}

export interface McpRole {
	id: string;
	name: string;
}

/** A group of permissions. One with a `key` loads its contents when it is opened. */
export interface McpPermissionGroup extends Partial<McpRolePermissions> {
	name: string;
	key?: string;
}

export interface McpRolePermissions {
	groups: McpPermissionGroup[];
	permissions: { name: string; description?: string }[];
}

/**
 * Whether the URL typed for a saved server leads to another host. Its saved
 * token and its assistants belong to the first one, so saving leaves them behind.
 */
export function movesToAnotherHost({ savedUrl, url }: { savedUrl?: string; url: string }): boolean {
	return !!savedUrl && URL.canParse(url) && new URL(savedUrl).origin !== new URL(url).origin;
}

/** The connection of an assistant to a server it isn't connected to, as the forms edit it. */
export const NOT_WANTED: McpConnection = { wanted: false, roleIds: null };

const OFFER_NAMES: Record<McpOffer, string[]> = { tools: ['tools'], skills: ['skills'], administration: ['roles', 'approvals'] };

/** What a server offers, in words, such as "tools, roles and approvals". */
export function describeMcpOffers(offers: McpOffer[]): string {
	return new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(offers.flatMap((offer) => OFFER_NAMES[offer]));
}

/**
 * The assistant's connections as the forms edit them, keyed by server id.
 * `roleIds` is null until the roles are changed, so saving leaves the roles of
 * the others as they are. `needsRoles` is whether the server gives roles,
 * unknown until it is asked or its roles are changed. `tools` and `skills` have
 * the names of the ones picked, and are missing until they are changed.
 */
export async function loadMcpConnections(assistantId: number | string): Promise<McpConnections> {
	const serverIds = await readJson<number[]>(await api.get(route('assistants.mcp-servers.index', { assistant: assistantId })));
	return Object.fromEntries(serverIds.map((serverId) => [serverId, { wanted: true, roleIds: null }]));
}

/** Where to ask a server for its roles: its saved URL and token, or the ones in the form when `isConnected` is false. */
export function mcpServerAddress({ id = null, name, url, token }: McpServerForm, isConnected: boolean): McpServerAddress {
	return isConnected ? { mcpServerId: id } : { mcpServerId: id, name: name || null, url: url || null, token: token || null };
}

/** What the server offers: `tools`, `skills` and `administration`, its roles and approvals. */
export async function loadMcpServerOffers(address: McpServerAddress): Promise<McpOffer[]> {
	return (await readJson<{ offers: McpOffer[] }>(await api.post(route('mcp-servers.capabilities.load'), address))).offers;
}

/** The roles the server gives its assistants, by id and name. */
export async function loadMcpServerRoles(address: McpServerAddress): Promise<McpRole[]> {
	return readJson(await api.post(route('mcp-servers.roles.load'), address));
}

/** What is inside one group of a role's permissions, or its outermost groups without a key. */
export async function loadMcpRolePermissions(address: McpServerAddress, roleId: string, groupKey: string | null = null): Promise<McpRolePermissions> {
	return readJson(await api.post(route('mcp-servers.roles.permissions.load', { role: roleId }), { ...address, group: groupKey }));
}

/** The ids of the roles the assistant has on a server it is connected to. */
export async function loadAssistantMcpRoleIds(assistantId: number | string, mcpServerId: number): Promise<string[]> {
	return (await readJson<{ roleIds: string[] }>(await api.get(route('assistants.mcp-servers.show', { assistant: assistantId, mcpServer: mcpServerId })))).roleIds;
}

/**
 * Connects the assistant to the server with the roles, which creates the
 * assistant there or replaces the roles it has; an empty list connects it to a
 * server that gives none. Null disconnects it.
 */
export async function setMcpConnection(assistantId: number | string, mcpServerId: number, roleIds: string[] | null): Promise<void> {
	const params = { assistant: assistantId, mcpServer: mcpServerId };
	await readJson(roleIds
		? await api.put(route('assistants.mcp-servers.update', params), { roleIds })
		: await api.delete(route('assistants.mcp-servers.destroy', params)));
}

/** Makes the tools and the skills the assistant can use from a server it is connected to exactly the ones named. Missing ones stay as they are. */
async function saveMcpTools(assistantId: number | string, mcpServerId: number, picked: Pick<McpConnection, 'tools' | 'skills'>) {
	await readJson(await api.put(route('assistants.mcp-servers.tools.update', { assistant: assistantId, mcpServer: mcpServerId }), picked));
}

/** Whether a server that gives roles is wanted without one picked. */
export function hasConnectionWithoutRoles(connections: McpConnections, connectedIds: number[] = []): boolean {
	return Object.entries(connections).some(([serverId, { wanted, roleIds, needsRoles }]) => wanted && needsRoles !== false
		&& (roleIds?.length === 0 || (roleIds === null && !connectedIds.includes(Number(serverId)))));
}

/**
 * The roles to connect the assistant with: the ones picked, or none on a
 * server it isn't connected to yet that gives none. Null when there is
 * nothing to connect.
 */
export function rolesToConnect({ wanted, roleIds, needsRoles }: McpConnection, isConnected: boolean): string[] | null {
	if (!wanted) return null;
	if (roleIds?.length) return roleIds;
	return needsRoles === false && !isConnected ? [] : null;
}

/**
 * Connects, gives roles to and disconnects the assistant until it has exactly
 * the wanted connections. A connection whose roles, tools or skills weren't changed
 * keeps them. Returns the ids it ends up connected to and the first error.
 */
export async function syncMcpConnections(assistantId: number | string, connectedIds: number[], connections: McpConnections): Promise<{ ids: number[]; failure: unknown }> {
	const connected = new Set(connectedIds);
	let failure: unknown = null;
	const changes: [serverId: number, roleIds: string[] | null][] = [
		...Object.entries(connections)
			.map(([serverId, connection]): [number, string[] | null] => [Number(serverId), rolesToConnect(connection, connected.has(Number(serverId)))])
			.filter(([, roleIds]) => roleIds !== null),
		...connectedIds.filter((serverId) => !connections[serverId]?.wanted).map((serverId): [number, null] => [serverId, null]),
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
	for (const [serverId, { wanted, tools, skills }] of Object.entries(connections)) {
		if (!wanted || !(tools || skills) || !connected.has(Number(serverId))) continue;
		try {
			await saveMcpTools(assistantId, Number(serverId), { tools, skills });
		} catch (error) {
			failure ??= error;
		}
	}
	return { ids: [...connected], failure };
}
