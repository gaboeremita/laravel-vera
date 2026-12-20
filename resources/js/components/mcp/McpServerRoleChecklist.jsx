import { useCallback, useState } from 'react';
import { loadMcpServerRoles, mcpServerAddress } from '../../utils/mcpConnections.js';
import CheckboxField from '../common/fields/CheckboxField.jsx';
import McpServerRoles from './McpServerRoles.jsx';

/**
 * Whether the assistant is connected to one MCP server, and with which of its
 * roles. Ticking the box asks the server for its roles, with the URL and token
 * `server` has right now, and unticks itself when the server can't be read.
 * `value` is `{ wanted, roleIds }`, and `onChange` gets the part that changed.
 * `remember` is the useLoadCache of whatever opens and closes around this.
 */
export default function McpServerRoleChecklist({ server, label, assistantId, isConnected, value, onChange, remember, addToast }) {
	const [isReaching, setIsReaching] = useState(false);
	const address = mcpServerAddress(server, isConnected);
	const loadRoles = useCallback((from) => remember(JSON.stringify([from]), () => loadMcpServerRoles(from)), [remember]);

	const tick = async (wanted) => {
		onChange({ wanted });
		if (!wanted || isConnected) return;
		setIsReaching(true);
		try {
			await loadRoles(address);
		} catch (error) {
			addToast(error.message || `Couldn't reach ${server.url}`, 'error');
			onChange({ wanted: false });
		} finally {
			setIsReaching(false);
		}
	};

	return (
		<div className="space-y-3">
			<CheckboxField label={label} checked={value.wanted} onChange={(wanted) => void tick(wanted)} />
			{isReaching && <p className="text-fg-3 text-xs cursor-effect">Loading roles...</p>}
			{value.wanted && !isReaching && (
				<McpServerRoles
					address={address}
					assistantId={assistantId}
					isConnected={isConnected}
					roleIds={value.roleIds}
					onChange={(roleIds) => onChange({ roleIds })}
					loadRoles={loadRoles}
					remember={remember}
					addToast={addToast}
				/>
			)}
		</div>
	);
}
