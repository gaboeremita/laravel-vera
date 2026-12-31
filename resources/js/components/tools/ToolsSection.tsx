import { route } from 'ziggy-js';
import useLoadCache from '../../hooks/useLoadCache.ts';
import type { SavedMcpServer } from '../../hooks/useMcpServers.ts';
import useMcpServerTools from '../../hooks/useMcpServerTools.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';
import type { AssistantDetails } from '../../utils/assistantDetails.ts';
import { NOT_WANTED } from '../../utils/mcpConnections.ts';
import type { McpConnection } from '../../utils/mcpConnections.ts';
import { loadToolGroups, pickedFromServer, startingToolNames, toolsIn, withPickedTools } from '../../utils/tools.ts';
import type { PickableTool, ToolGroup as Group, ToolsByServer } from '../../utils/tools.ts';
import McpServerRoleChecklist from '../mcp/McpServerRoleChecklist.tsx';
import ToolGroup from './ToolGroup.tsx';
import ToolGroupCheckbox from './ToolGroupCheckbox.tsx';

interface ToolsSectionProps {
	details: AssistantDetails;
	onChange: (change: (current: AssistantDetails) => Partial<AssistantDetails>) => void;
	isNpc: boolean;
	assistantId?: number | string | null;
	connectedMcpServerIds: number[];
	addToast: AddToast;
}

const loadMcpServers = async () => readJson<SavedMcpServer[]>(await api.get(route('mcp-servers.index')));

const NO_TOOLS: never[] = [];

function serverToolsNote(listed: ToolsByServer[number] | undefined, isConnected: boolean) {
	if (!listed) return <p className="text-fg-3 text-xs cursor-effect">Loading tools...</p>;
	if ('error' in listed) return <p className="text-danger text-xs">Couldn&apos;t load the server&apos;s tools: {listed.error}</p>;
	if (listed.tools.length > 0 || listed.skills.length > 0) return null;
	return (
		<p className="text-fg-3 text-xs">
			{isConnected ? 'This server has no tools for them.' : 'This server lists its tools once they are connected. They start with all of them, and you can untick some after saving.'}
		</p>
	);
}

/**
 * The tools an assistant or NPC can use: VERA's own and, in agent mode, those
 * of the user's MCP servers, which are also connected here. `onChange` gets a
 * function of the current details, so changes made while a server answers
 * aren't lost.
 */
export default function ToolsSection({ details, onChange, isNpc, assistantId = null, connectedMcpServerIds, addToast }: ToolsSectionProps) {
	const { data: allGroups, isLoading } = useServerData(loadToolGroups, { initial: NO_TOOLS, failure: 'Failed to load the tools', addToast });
	const { data: servers } = useServerData(loadMcpServers, { initial: NO_TOOLS, failure: 'Failed to load the MCP servers', addToast });
	const serverTools = useMcpServerTools(servers, details.mcpConnections, connectedMcpServerIds, assistantId, addToast);
	const remember = useLoadCache();
	const isAgent = details.mode === 'agent';
	const startingTools = startingToolNames(allGroups, isNpc);

	const changeConnection = (serverId: number) => (changes: Partial<McpConnection>) => onChange((current) => ({
		mcpConnections: { ...current.mcpConnections, [serverId]: { ...(current.mcpConnections[serverId] ?? NOT_WANTED), ...changes } },
	}));

	const serverGroup = (server: SavedMcpServer): Group => {
		const isConnected = connectedMcpServerIds.includes(server.id);
		const connection = details.mcpConnections[server.id] ?? NOT_WANTED;
		const listed = serverTools[server.id];
		const { tools, skills } = connection.wanted && listed && 'tools' in listed ? listed : { tools: NO_TOOLS, skills: NO_TOOLS };

		return {
			key: `mcp-${server.id}`,
			name: server.name,
			serverId: server.id,
			tools,
			groups: skills.length > 0
				? [{ key: `mcp-${server.id}-skills`, name: 'Skills', serverId: server.id, kind: 'skills', tools: skills, groups: NO_TOOLS, intro: <p className="text-fg-3 text-xs">Tested methods they open when a question needs one. The code of a skill runs in an isolated container and can only read data.</p> }]
				: NO_TOOLS,
			intro: (
				<>
					<McpServerRoleChecklist
						server={server}
						label="Connect to this server"
						assistantId={assistantId}
						isConnected={isConnected}
						value={connection}
						onChange={changeConnection(server.id)}
						remember={remember}
						addToast={addToast}
					/>
					{connection.wanted && serverToolsNote(listed, isConnected)}
				</>
			),
		};
	};

	const groups: Group[] = [
		...allGroups.filter((group) => isAgent || !group.agentOnly),
		...(isAgent ? [{
			key: 'mcp',
			name: 'MCP servers',
			tools: NO_TOOLS,
			groups: servers.map(serverGroup),
			intro: servers.length === 0 && <p className="text-fg-3 text-xs">No MCP servers added yet. Add them on the MCP Servers page.</p>,
		}] : []),
	];

	const isPicked = ({ name, serverId, kind }: PickableTool) => (serverId === null
		? (details.tools ?? startingTools).includes(name)
		: pickedFromServer(details.mcpConnections[serverId], serverTools[serverId], kind).includes(name));
	const pick = (tools: PickableTool[], checked: boolean) => onChange((current) => withPickedTools(current, tools, checked, { startingTools, serverTools }));

	return (
		<div className="space-y-2">
			{isLoading ? <p className="text-fg-3 text-xs cursor-effect">Loading tools...</p> : allGroups.length > 0 && (
				<>
					<ToolGroupCheckbox label="All tools" tools={groups.flatMap(toolsIn)} isPicked={isPicked} onPick={pick} />
					{groups.map((group) => <ToolGroup key={group.key} group={group} isPicked={isPicked} onPick={pick} />)}
				</>
			)}
		</div>
	);
}
