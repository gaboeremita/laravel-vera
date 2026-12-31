import { route } from 'ziggy-js';
import type { ServerRequest } from '../utils/api.ts';
import { rolesToConnect } from '../utils/mcpConnections.ts';
import type { McpConnections } from '../utils/mcpConnections.ts';
import { failureReason } from '../utils/failureReason.ts';
import { serverApi } from './serverApi.ts';

/** The connection of an assistant to a server. */
interface ConnectionOfAssistant {
	assistantId: number;
	mcpServerId: number;
}

interface WantedConnections {
	assistantId: number;
	connectedIds: number[];
	connections: McpConnections;
}

/** The ids of the servers an assistant ended up connected to, and why the first change that failed did. */
interface SyncedConnections {
	ids: number[];
	failure: string | null;
}

/**
 * Connects the assistant to the server with the roles, which creates the
 * assistant there or replaces the roles it has; an empty list connects it to a
 * server that gives none. Null disconnects it.
 */
function connectionRequest({ assistantId, mcpServerId }: ConnectionOfAssistant, roleIds: string[] | null): ServerRequest {
	const params = { assistant: assistantId, mcpServer: mcpServerId };

	return roleIds
		? { url: route('assistants.mcp-servers.update', params), method: 'PUT', body: { roleIds } }
		: { url: route('assistants.mcp-servers.destroy', params), method: 'DELETE' };
}

export const {
	useConnectedMcpServerIdsQuery,
	useAssistantMcpRoleIdsQuery,
	useSetMcpConnectionMutation,
	useSyncMcpConnectionsMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		connectedMcpServerIds: build.query<number[], number>({
			query: (assistant) => ({ url: route('assistants.mcp-servers.index', { assistant }), failure: 'Failed to load MCP servers' }),
			providesTags: [{ type: 'McpConnection', id: 'LIST' }],
		}),
		/** The ids of the roles the assistant has on a server it is connected to. */
		assistantMcpRoleIds: build.query<string[], ConnectionOfAssistant>({
			query: ({ assistantId, mcpServerId }) => ({ url: route('assistants.mcp-servers.show', { assistant: assistantId, mcpServer: mcpServerId }), failure: "Failed to load the server's roles" }),
			transformResponse: ({ roleIds }: { roleIds: string[] }) => roleIds,
			providesTags: (_roleIds, _error, { mcpServerId }) => [{ type: 'McpConnection', id: mcpServerId }],
		}),
		setMcpConnection: build.mutation<unknown, ConnectionOfAssistant & { roleIds: string[] | null }>({
			query: ({ roleIds, ...connection }) => connectionRequest(connection, roleIds),
			invalidatesTags: (_saved, _error, { mcpServerId }) => [{ type: 'McpConnection', id: 'LIST' }, { type: 'McpConnection', id: mcpServerId }],
		}),
		/**
		 * Connects, gives roles to and disconnects the assistant until it has
		 * exactly the wanted connections. A connection whose roles, tools or
		 * skills weren't changed keeps them.
		 */
		syncMcpConnections: build.mutation<SyncedConnections, WantedConnections>({
			queryFn: async ({ assistantId, connectedIds, connections }, _api, _options, request) => {
				const connected = new Set(connectedIds);
				let failure: string | null = null;
				const succeeds = async (change: ServerRequest) => {
					const { error } = await request(change);
					if (error) failure ??= failureReason(error, '');
					return !error;
				};

				const changes: [mcpServerId: number, roleIds: string[] | null][] = [
					...Object.entries(connections)
						.map(([serverId, connection]): [number, string[] | null] => [Number(serverId), rolesToConnect(connection, connected.has(Number(serverId)))])
						.filter(([, roleIds]) => roleIds !== null),
					...connectedIds.filter((serverId) => !connections[serverId]?.wanted).map((serverId): [number, null] => [serverId, null]),
				];
				for (const [mcpServerId, roleIds] of changes) {
					if (!await succeeds(connectionRequest({ assistantId, mcpServerId }, roleIds))) continue;
					if (roleIds) connected.add(mcpServerId);
					else connected.delete(mcpServerId);
				}
				for (const [serverId, { wanted, tools, skills }] of Object.entries(connections)) {
					if (!wanted || !(tools || skills) || !connected.has(Number(serverId))) continue;
					await succeeds({ url: route('assistants.mcp-servers.tools.update', { assistant: assistantId, mcpServer: Number(serverId) }), method: 'PUT', body: { tools, skills } });
				}

				return { data: { ids: [...connected], failure } };
			},
			invalidatesTags: ['McpConnection'],
		}),
	}),
});
