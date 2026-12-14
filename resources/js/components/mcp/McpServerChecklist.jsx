import { route } from 'ziggy-js';
import useServerData from '../../hooks/useServerData.js';
import { api, readJson } from '../../utils/api.js';
import { FIELD_LABEL } from '../../utils/formFieldStyles.js';
import { CheckboxField } from '../common/FormFields.jsx';

const loadMcpServers = async () => readJson(await api.get(route('mcp-servers.index')));

/**
 * The user's MCP servers as checkboxes: the ones ticked are the servers the
 * assistant gets connected to when it's saved.
 */
export default function McpServerChecklist({ value, onChange, addToast }) {
	const { data: servers } = useServerData(loadMcpServers, { initial: [], failure: 'Failed to load the MCP servers', addToast });
	const toggle = (serverId, checked) => onChange(checked ? [...value, serverId] : value.filter((id) => id !== serverId));

	return (
		<div className="space-y-2">
			<p className={FIELD_LABEL}>MCP Servers</p>
			{servers.length === 0 && <p className="text-fg-3 text-xs">No MCP servers added yet. Add them on the MCP Servers page.</p>}
			{servers.map((server) => (
				<CheckboxField key={server.id} label={server.name} checked={value.includes(server.id)} onChange={(checked) => toggle(server.id, checked)} />
			))}
		</div>
	);
}
