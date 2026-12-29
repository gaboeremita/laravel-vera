import { route } from 'ziggy-js';
import { api, readJson } from './api.js';
import { mcpServerAddress } from './mcpConnections.js';

/** VERA's own tools, in groups that can hold more groups. */
export async function loadToolGroups() {
	return readJson(await api.get(route('tools.index')));
}

/** The tools and skills a server lists, and the ones `picked` for an assistant connected to it. */
export async function loadMcpServerTools(server, assistantId, isConnected) {
	return isConnected
		? readJson(await api.get(route('assistants.mcp-servers.tools.index', { assistant: assistantId, mcpServer: server.id })))
		: readJson(await api.post(route('mcp-servers.tools.load'), mcpServerAddress(server, false)));
}

/** The names of the tools of a group and of every group inside it. */
export function toolNamesIn({ tools, groups }) {
	return [...tools.map((tool) => tool.name), ...groups.flatMap(toolNamesIn)];
}

/** The names of the tools a new assistant or NPC has until some are picked. An assistant starts without any. */
export function startingToolNames(groups, isNpc) {
	return isNpc ? groups.filter((group) => group.npcsStartWithIt).flatMap(toolNamesIn) : [];
}

/** Every tool of a group and of the groups inside it, each with the `serverId` of its MCP server, null for VERA's own, and its `kind`: tools or skills. */
export function toolsIn({ tools, groups, serverId = null, kind = 'tools' }) {
	return [...tools.map((tool) => ({ ...tool, serverId, kind })), ...groups.flatMap(toolsIn)];
}

/** The names with others added, or taken away. */
export function withNames(names, changed, isPicked) {
	return isPicked ? [...new Set([...names, ...changed])] : names.filter((name) => !changed.includes(name));
}

/**
 * The names of the tools, or the skills, picked from an MCP server: the ones
 * picked in the form, else the saved ones, else all of them, which a new
 * connection starts with.
 */
export function pickedFromServer(connection, listed, kind) {
	return connection?.[kind] ?? listed.picked?.[kind] ?? listed[kind].map((tool) => tool.name);
}

/**
 * The part of the assistant's details that changes when tools are ticked or
 * unticked. `details.tools` is null until one is picked for a new assistant
 * or NPC, who has the `startingTools` until then.
 */
export function withPickedTools(details, tools, isPicked, { startingTools, serverTools }) {
	const own = tools.filter((tool) => tool.serverId === null).map((tool) => tool.name);
	const ofServers = tools.filter((tool) => tool.serverId !== null);
	const picksOf = (serverId) => Object.entries(Object.groupBy(ofServers.filter((tool) => tool.serverId === serverId), ({ kind }) => kind))
		.map(([kind, changed]) => [kind, withNames(pickedFromServer(details.mcpConnections[serverId], serverTools[serverId], kind), changed.map(({ name }) => name), isPicked)]);

	return {
		...(own.length > 0 && { tools: withNames(details.tools ?? startingTools, own, isPicked) }),
		...(ofServers.length > 0 && {
			mcpConnections: {
				...details.mcpConnections,
				...Object.fromEntries(ofServers.map(({ serverId }) => [serverId, { ...details.mcpConnections[serverId], ...Object.fromEntries(picksOf(serverId)) }])),
			},
		}),
	};
}

/** The name of a tool as words, without the server it belongs to: `my_company__run_query` is `run query`. */
function spokenToolName(name) {
	return name.replace(/^.+?__/, '').replaceAll(/[_-]+/g, ' ');
}

/** A tool call as the chat tells it, while it runs or after. */
export function toolCallText({ name, isRunning }, callerName) {
	return isRunning ? `${callerName} is calling ${spokenToolName(name)}…` : `${callerName} called ${spokenToolName(name)}`;
}

/** Whether a tool call failed. A tool that can say what went wrong puts it in its result. */
export function hasFailed({ error, result }) {
	return Boolean(error ?? result?.error);
}
