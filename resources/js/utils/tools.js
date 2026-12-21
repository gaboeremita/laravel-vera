import { route } from 'ziggy-js';
import { api, readJson } from './api.js';
import { mcpServerAddress } from './mcpConnections.js';

/** VERA's own tools, in groups that can hold more groups. */
export async function loadToolGroups() {
	return readJson(await api.get(route('tools.index')));
}

/** The tools a server lists, and the ones picked for an assistant connected to it. */
export async function loadMcpServerTools(server, assistantId, isConnected) {
	return isConnected
		? readJson(await api.get(route('assistants.mcp-servers.tools.index', { assistant: assistantId, mcpServer: server.id })))
		: { tools: await readJson(await api.post(route('mcp-servers.tools.load'), mcpServerAddress(server, false))), picked: null };
}

/** The names of the tools of a group and of every group inside it. */
export function toolNamesIn({ tools, groups }) {
	return [...tools.map((tool) => tool.name), ...groups.flatMap(toolNamesIn)];
}

/** The names of the tools a new assistant or NPC has until some are picked. An assistant starts without any. */
export function startingToolNames(groups, isNpc) {
	return isNpc ? groups.filter((group) => group.npcsStartWithIt).flatMap(toolNamesIn) : [];
}

/** Every tool of a group and of the groups inside it, each with the `serverId` of its MCP server, null for VERA's own. */
export function toolsIn({ tools, groups, serverId = null }) {
	return [...tools.map((tool) => ({ ...tool, serverId })), ...groups.flatMap(toolsIn)];
}

/** The names with others added, or taken away. */
export function withNames(names, changed, isPicked) {
	return isPicked ? [...new Set([...names, ...changed])] : names.filter((name) => !changed.includes(name));
}

/**
 * The names picked from an MCP server: the ones picked in the form, else the
 * saved ones, else all of them, which a new connection starts with.
 */
export function pickedFromServer(connection, listed) {
	return connection?.tools ?? listed.picked ?? listed.tools.map((tool) => tool.name);
}

/**
 * The part of the assistant's details that changes when tools are ticked or
 * unticked. `details.tools` is null until one is picked for a new assistant
 * or NPC, who has the `startingTools` until then.
 */
export function withPickedTools(details, tools, isPicked, { startingTools, serverTools }) {
	const own = tools.filter((tool) => tool.serverId === null).map((tool) => tool.name);
	const serverIds = [...new Set(tools.map((tool) => tool.serverId).filter((serverId) => serverId !== null))];

	return {
		...(own.length > 0 && { tools: withNames(details.tools ?? startingTools, own, isPicked) }),
		...(serverIds.length > 0 && {
			mcpConnections: {
				...details.mcpConnections,
				...Object.fromEntries(serverIds.map((serverId) => {
					const connection = details.mcpConnections[serverId];
					const names = tools.filter((tool) => tool.serverId === serverId).map((tool) => tool.name);
					return [serverId, { ...connection, tools: withNames(pickedFromServer(connection, serverTools[serverId]), names, isPicked) }];
				})),
			},
		}),
	};
}
