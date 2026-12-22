import { useCallback } from 'react';
import { loadMcpServerTools } from '../utils/tools.js';
import useServerData from './useServerData.js';

const NOTHING_LISTED = {};

/**
 * The tools and skills of the servers an assistant is, or is about to be,
 * connected to, by server id: `{ tools, skills, picked }`, or `{ error }` for a server that couldn't
 * be read. A server is missing while it's being asked.
 */
export default function useMcpServerTools(servers, connections, connectedIds, assistantId, addToast) {
	const wanted = JSON.stringify(servers
		.filter((server) => connections[server.id]?.wanted)
		.map(({ id, name, url }) => ({ server: { id, name, url }, isConnected: connectedIds.includes(id) })));

	const load = useCallback(async () => Object.fromEntries(await Promise.all(JSON.parse(wanted).map(async ({ server, isConnected }) => {
		try {
			return [server.id, await loadMcpServerTools(server, assistantId, isConnected)];
		} catch (error) {
			return [server.id, { error: error.message }];
		}
	}))), [wanted, assistantId]);

	return useServerData(load, { initial: NOTHING_LISTED, failure: "Failed to load the servers' tools", addToast }).data;
}
