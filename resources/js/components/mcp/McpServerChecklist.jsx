import { route } from 'ziggy-js';
import useServerData from '../../hooks/useServerData.js';
import { api, readJson } from '../../utils/api.js';
import { FIELD_LABEL } from '../../utils/formFieldStyles.js';
import { NOT_WANTED } from '../../utils/mcpConnections.js';
import McpServerConnectionAccordion from './McpServerConnectionAccordion.jsx';

const loadMcpServers = async () => readJson(await api.get(route('mcp-servers.index')));

/**
 * The user's MCP servers, each with the roles the assistant gets there. The
 * ones ticked are the servers the assistant is connected to when it's saved.
 * `value` is the connections by server id; `onChange` gets a function of the
 * current details, so changes made while a server answers aren't lost.
 */
export default function McpServerChecklist({ value, assistantId = null, connectedIds, onChange, addToast }) {
	const { data: servers } = useServerData(loadMcpServers, { initial: [], failure: 'Failed to load the MCP servers', addToast });
	const change = (serverId) => (changes) => onChange((current) => ({
		mcpConnections: { ...current.mcpConnections, [serverId]: { ...(current.mcpConnections[serverId] ?? NOT_WANTED), ...changes } },
	}));

	return (
		<div className="space-y-2">
			<p className={FIELD_LABEL}>MCP Servers</p>
			{servers.length === 0 && <p className="text-fg-3 text-xs">No MCP servers added yet. Add them on the MCP Servers page.</p>}
			{servers.map((server) => (
				<McpServerConnectionAccordion
					key={server.id}
					server={server}
					assistantId={assistantId}
					isConnected={connectedIds.includes(server.id)}
					value={value[server.id] ?? NOT_WANTED}
					onChange={change(server.id)}
					addToast={addToast}
				/>
			))}
		</div>
	);
}
