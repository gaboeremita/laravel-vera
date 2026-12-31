import { route } from 'ziggy-js';
import { mcpServerAddress } from '../utils/mcpConnections.ts';
import type { McpOffer, McpRole, McpRolePermissions, McpServerAddress } from '../utils/mcpConnections.ts';
import { failureReason } from '../utils/failureReason.ts';
import type { McpServerTools, ToolsByServer } from '../utils/tools.ts';
import { serverApi } from './serverApi.ts';

/** An MCP server as the server sends it, without its token. */
export interface SavedMcpServer {
	id: number;
	name: string;
	url: string;
	has_token: boolean;
	offers: McpOffer[];
}

interface ListedServer extends Pick<SavedMcpServer, 'id' | 'name' | 'url'> {
	isConnected: boolean;
}

/** The servers to list the tools of, for an assistant that may be connected to some of them. */
interface ToolsOfServers {
	assistantId: number | null;
	servers: ListedServer[];
}

/** One group of a role's permissions, or its outermost groups with a null `groupKey`. */
export interface PermissionsOfRole {
	address: McpServerAddress;
	roleId: string;
	groupKey: string | null;
}

export const {
	useMcpServersQuery,
	useSaveMcpServerMutation,
	useDeleteMcpServerMutation,
	useLazyMcpServerOffersQuery,
	useMcpServerRolesQuery,
	useLazyMcpServerRolesQuery,
	useMcpRolePermissionsQuery,
	useMcpServerToolsQuery,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		mcpServers: build.query<SavedMcpServer[], void>({
			query: () => ({ url: route('mcp-servers.index'), failure: 'Failed to load MCP servers' }),
			providesTags: ['McpServer'],
		}),
		/** Saves a server, or creates one without an id. */
		saveMcpServer: build.mutation<SavedMcpServer, { id?: number; payload: Record<string, unknown> }>({
			query: ({ id, payload }) => (id
				? { url: route('mcp-servers.update', { mcpServer: id }), method: 'PATCH', body: payload }
				: { url: route('mcp-servers.store'), method: 'POST', body: payload }),
			invalidatesTags: ['McpServer', { type: 'McpConnection', id: 'LIST' }],
		}),
		deleteMcpServer: build.mutation<unknown, number>({
			query: (mcpServer) => ({ url: route('mcp-servers.destroy', { mcpServer }), method: 'DELETE', success: 'MCP server deleted', failure: 'Failed to delete MCP server' }),
			invalidatesTags: ['McpServer', { type: 'McpConnection', id: 'LIST' }],
		}),
		/** What the server offers: `tools`, `skills` and `administration`, its roles and approvals. */
		mcpServerOffers: build.query<McpOffer[], McpServerAddress>({
			query: (address) => ({ url: route('mcp-servers.capabilities.load'), method: 'POST', body: address, failure: `Couldn't reach ${address.url ?? 'the server'}` }),
			transformResponse: ({ offers }: { offers: McpOffer[] }) => offers,
		}),
		/** The roles the server gives its assistants, by id and name. */
		mcpServerRoles: build.query<McpRole[], McpServerAddress>({
			query: (address) => ({ url: route('mcp-servers.roles.load'), method: 'POST', body: address, failure: "Failed to load the server's roles" }),
		}),
		mcpRolePermissions: build.query<McpRolePermissions, PermissionsOfRole>({
			query: ({ address, roleId, groupKey }) => ({ url: route('mcp-servers.roles.permissions.load', { role: roleId }), method: 'POST', body: { ...address, group: groupKey }, failure: 'Failed to load the permissions' }),
		}),
		/** The tools and skills each server lists, with the ones `picked` for an assistant connected to it, or why it couldn't be read. */
		mcpServerTools: build.query<ToolsByServer, ToolsOfServers>({
			queryFn: async ({ assistantId, servers }, _api, _options, request) => {
				const listed = await Promise.all(servers.map(async ({ isConnected, ...server }): Promise<[number, ToolsByServer[number]]> => {
					const { data, error } = await request(isConnected && assistantId !== null
						? route('assistants.mcp-servers.tools.index', { assistant: assistantId, mcpServer: server.id })
						: { url: route('mcp-servers.tools.load'), method: 'POST', body: mcpServerAddress(server, false) });
					return [server.id, error ? { error: failureReason(error, "Failed to load the servers' tools") } : data as McpServerTools];
				}));

				return { data: Object.fromEntries(listed) };
			},
			providesTags: (_listed, _error, { servers }) => ['McpServer', ...servers.map(({ id }) => ({ type: 'McpConnection' as const, id }))],
		}),
	}),
});
