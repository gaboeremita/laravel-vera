import { useCallback, useState } from 'react';
import useServerData from '../../hooks/useServerData.js';
import { loadAssistantMcpRoleIds, loadMcpRolePermissions } from '../../utils/mcpConnections.js';
import McpRoleAccordion from './McpRoleAccordion.jsx';

/**
 * The roles of an MCP server, with the ones the assistant gets ticked.
 * `roleIds` is null until one is ticked or unticked, and the roles the
 * assistant already has there show meanwhile. `address` is read once, so
 * typing another URL or token doesn't ask the server on every key.
 */
export default function McpServerRoles({ address: currentAddress, assistantId, isConnected, roleIds, onChange, loadRoles, remember, addToast }) {
	const [address] = useState(currentAddress);
	const [hadRoles] = useState(isConnected);

	const load = useCallback(async () => {
		const [roles, savedRoleIds] = await Promise.all([
			loadRoles(address),
			hadRoles ? remember(`saved roles ${address.mcpServerId}`, () => loadAssistantMcpRoleIds(assistantId, address.mcpServerId)) : [],
		]);
		return { roles, savedRoleIds };
	}, [address, assistantId, hadRoles, loadRoles, remember]);
	const { data, isLoading } = useServerData(load, { initial: null, failure: "Failed to load the server's roles", addToast });

	const loadPermissions = useCallback(
		(roleId, groupKey) => remember(JSON.stringify([address, roleId, groupKey]), () => loadMcpRolePermissions(address, roleId, groupKey)),
		[address, remember],
	);

	if (isLoading) return <p className="text-fg-3 text-xs cursor-effect">Loading roles...</p>;
	if (!data) return <p className="text-danger text-xs">Couldn't load the server's roles.</p>;
	if (data.roles.length === 0) return <p className="text-fg-3 text-xs">This server has no roles to give.</p>;

	const ticked = roleIds ?? data.savedRoleIds;

	return (
		<div className="space-y-2">
			{data.roles.map((role) => (
				<McpRoleAccordion
					key={role.id}
					role={role}
					checked={ticked.includes(role.id)}
					onChange={(checked) => onChange(checked ? [...ticked, role.id] : ticked.filter((id) => id !== role.id))}
					loadPermissions={loadPermissions}
					addToast={addToast}
				/>
			))}
			{ticked.length === 0 && <p className="text-fg-3 text-xs">Pick at least one role.</p>}
		</div>
	);
}
