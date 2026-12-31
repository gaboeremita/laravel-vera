import type { ReactNode } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from './api.ts';
import type { ToolCall } from '../types/chat.ts';
import type { AssistantDetails } from './assistantDetails.ts';
import { mcpServerAddress, NOT_WANTED } from './mcpConnections.ts';
import type { McpConnection, McpServerForm } from './mcpConnections.ts';

/** Which of the things an MCP server lists: its tools or its skills. */
export type ToolKind = 'tools' | 'skills';

export interface Tool {
	name: string;
	label: string;
	description: string;
	warning?: string;
}

/** Tools the user picks together. Those of an MCP server have its `serverId`. */
export interface ToolGroup {
	key: string;
	name: string;
	agentOnly?: boolean;
	npcsStartWithIt?: boolean;
	serverId?: number;
	kind?: ToolKind;
	intro?: ReactNode;
	tools: Tool[];
	groups: ToolGroup[];
}

export interface PickableTool extends Tool {
	serverId: number | null;
	kind: ToolKind;
}

export interface McpServerTools {
	tools: Tool[];
	skills: Tool[];
	picked?: Record<ToolKind, string[]>;
}

/** What each server lists, by its id, or why it couldn't be read. A server is missing while it is being asked. */
export type ToolsByServer = Record<number, McpServerTools | { error: string }>;

const KINDS: ToolKind[] = ['tools', 'skills'];

type ToolChoices = Pick<AssistantDetails, 'tools' | 'mcpConnections'>;

/** VERA's own tools, in groups that can hold more groups. */
export async function loadToolGroups(): Promise<ToolGroup[]> {
	return readJson(await api.get(route('tools.index')));
}

/** The tools and skills a server lists, and the ones `picked` for an assistant connected to it. */
export async function loadMcpServerTools(server: McpServerForm & { id: number }, assistantId: number | string | null, isConnected: boolean): Promise<McpServerTools> {
	return isConnected && assistantId !== null
		? readJson(await api.get(route('assistants.mcp-servers.tools.index', { assistant: assistantId, mcpServer: server.id })))
		: readJson(await api.post(route('mcp-servers.tools.load'), mcpServerAddress(server, false)));
}

/** The names of the tools of a group and of every group inside it. */
export function toolNamesIn({ tools, groups }: Pick<ToolGroup, 'tools' | 'groups'>): string[] {
	return [...tools.map((tool) => tool.name), ...groups.flatMap(toolNamesIn)];
}

/** The names of the tools a new assistant or NPC has until some are picked. An assistant starts without any. */
export function startingToolNames(groups: ToolGroup[], isNpc: boolean): string[] {
	return isNpc ? groups.filter((group) => group.npcsStartWithIt).flatMap(toolNamesIn) : [];
}

/** Every tool of a group and of the groups inside it, each with the `serverId` of its MCP server, null for VERA's own, and its `kind`: tools or skills. */
export function toolsIn({ tools, groups, serverId, kind = 'tools' }: ToolGroup): PickableTool[] {
	return [...tools.map((tool) => ({ ...tool, serverId: serverId ?? null, kind })), ...groups.flatMap(toolsIn)];
}

/** The names with others added, or taken away. */
export function withNames(names: string[], changed: string[], isPicked: boolean): string[] {
	return isPicked ? [...new Set([...names, ...changed])] : names.filter((name) => !changed.includes(name));
}

/**
 * The names of the tools, or the skills, picked from an MCP server: the ones
 * picked in the form, else the saved ones, else all of them, which a new
 * connection starts with.
 */
export function pickedFromServer(connection: McpConnection | undefined, listed: ToolsByServer[number] | undefined, kind: ToolKind): string[] {
	const read = listed && 'tools' in listed ? listed : null;
	return connection?.[kind] ?? read?.picked?.[kind] ?? read?.[kind].map((tool) => tool.name) ?? [];
}

/**
 * The part of the assistant's details that changes when tools are ticked or
 * unticked. `details.tools` is null until one is picked for a new assistant
 * or NPC, who has the `startingTools` until then.
 */
export function withPickedTools(
	details: ToolChoices,
	tools: PickableTool[],
	isPicked: boolean,
	{ startingTools, serverTools }: { startingTools: string[]; serverTools: ToolsByServer },
): Partial<ToolChoices> {
	const own = tools.filter((tool) => tool.serverId === null).map((tool) => tool.name);
	const serverIds = [...new Set(tools.map((tool) => tool.serverId))].filter((serverId) => serverId !== null);
	const connectionOf = (serverId: number): McpConnection => {
		const saved = details.mcpConnections[serverId];
		const connection = { ...(saved ?? NOT_WANTED) };
		for (const kind of KINDS) {
			const changed = tools.filter((tool) => tool.serverId === serverId && tool.kind === kind).map(({ name }) => name);
			if (changed.length > 0) connection[kind] = withNames(pickedFromServer(saved, serverTools[serverId], kind), changed, isPicked);
		}
		return connection;
	};

	return {
		...(own.length > 0 && { tools: withNames(details.tools ?? startingTools, own, isPicked) }),
		...(serverIds.length > 0 && {
			mcpConnections: {
				...details.mcpConnections,
				...Object.fromEntries(serverIds.map((serverId) => [serverId, connectionOf(serverId)])),
			},
		}),
	};
}

/** The name of a tool as words, without the server it belongs to: `my_company__run_query` is `run query`. */
function spokenToolName(name: string) {
	return name.replace(/^.+?__/, '').replaceAll(/[_-]+/g, ' ');
}

/** A tool call as the chat tells it, while it runs or after. */
export function toolCallText({ name, isRunning }: Pick<ToolCall, 'name' | 'isRunning'>, callerName: string): string {
	return isRunning ? `${callerName} is calling ${spokenToolName(name)}…` : `${callerName} called ${spokenToolName(name)}`;
}

/** Whether a tool call failed. A tool that can say what went wrong puts it in its result. */
export function hasFailed({ error, result }: Pick<ToolCall, 'error' | 'result'>): boolean {
	return Boolean(error ?? result?.error);
}
