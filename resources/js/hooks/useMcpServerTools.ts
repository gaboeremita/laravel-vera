import { useCallback } from 'react';
import type { McpConnections } from '../utils/mcpConnections.ts';
import { failureReason } from '../utils/reportChange.ts';
import { loadMcpServerTools } from '../utils/tools.ts';
import type { ToolsByServer } from '../utils/tools.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

interface ListedServer {
	id: number;
	name: string;
	url: string;
}

interface WantedServer {
	server: ListedServer;
	isConnected: boolean;
}

const FAILURE = "Failed to load the servers' tools";
const NOTHING_LISTED: ToolsByServer = {};

/**
 * The tools and skills of the servers an assistant is, or is about to be,
 * connected to, by server id: `{ tools, skills, picked }`, or `{ error }` for a server that couldn't
 * be read. A server is missing while it's being asked.
 */
export default function useMcpServerTools(servers: ListedServer[], connections: McpConnections, connectedIds: number[], assistantId: number | string | null, addToast: AddToast): ToolsByServer {
	const wanted = JSON.stringify(servers
		.filter((server) => connections[server.id]?.wanted)
		.map(({ id, name, url }): WantedServer => ({ server: { id, name, url }, isConnected: connectedIds.includes(id) })));

	const load = useCallback(async (): Promise<ToolsByServer> => Object.fromEntries(await Promise.all((JSON.parse(wanted) as WantedServer[]).map(async ({ server, isConnected }): Promise<[number, ToolsByServer[number]]> => {
		try {
			return [server.id, await loadMcpServerTools(server, assistantId, isConnected)];
		} catch (error) {
			return [server.id, { error: failureReason(error, FAILURE) }];
		}
	}))), [wanted, assistantId]);

	return useServerData(load, { initial: NOTHING_LISTED, failure: FAILURE, addToast }).data;
}
