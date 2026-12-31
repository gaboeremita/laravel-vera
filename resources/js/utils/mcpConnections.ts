export type McpOffer = 'tools' | 'skills' | 'administration';

/** An assistant's connection to a server, as the forms edit it. See toMcpConnections for what a missing or null value means. */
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
export function toMcpConnections(connectedIds: number[]): McpConnections {
	return Object.fromEntries(connectedIds.map((serverId) => [serverId, { wanted: true, roleIds: null }]));
}

/** Where to ask a server for its roles: its saved URL and token, or the ones in the form when `isConnected` is false. */
export function mcpServerAddress({ id = null, name, url, token }: McpServerForm, isConnected: boolean): McpServerAddress {
	return isConnected ? { mcpServerId: id } : { mcpServerId: id, name: name || null, url: url || null, token: token || null };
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
