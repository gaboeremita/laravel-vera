import { useCallback, useState } from 'react';
import type { LoadOnce } from '../../hooks/useLoadCache.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { loadAssistantMcpRoleIds, loadMcpRolePermissions } from '../../utils/mcpConnections.ts';
import type { McpRole, McpServerAddress } from '../../utils/mcpConnections.ts';
import McpRoleAccordion from './McpRoleAccordion.tsx';

interface McpServerRolesProps {
	address: McpServerAddress;
	assistantId: number | string | null;
	isConnected: boolean;
	roleIds: string[] | null;
	onChange: (roleIds: string[]) => void;
	loadRoles: (address: McpServerAddress) => Promise<McpRole[]>;
	remember: LoadOnce;
	addToast: AddToast;
}

interface ServerRoles {
	roles: McpRole[];
	savedRoleIds: string[];
}

/**
 * The roles of an MCP server, with the ones the assistant gets ticked.
 * `roleIds` is null until one is ticked or unticked, and the roles the
 * assistant already has there show meanwhile. `address` is read once, so
 * typing another URL or token doesn't ask the server on every key.
 */
export default function McpServerRoles({ address: currentAddress, assistantId, isConnected, roleIds, onChange, loadRoles, remember, addToast }: McpServerRolesProps) {
	const [address] = useState(currentAddress);
	const [hadRoles] = useState(isConnected);

	const load = useCallback(async (): Promise<ServerRoles> => {
		const { mcpServerId } = address;
		const [roles, savedRoleIds] = await Promise.all([
			loadRoles(address),
			hadRoles && assistantId !== null && mcpServerId !== null ? remember(`saved roles ${mcpServerId}`, () => loadAssistantMcpRoleIds(assistantId, mcpServerId)) : [],
		]);
		return { roles, savedRoleIds };
	}, [address, assistantId, hadRoles, loadRoles, remember]);
	const { data, isLoading } = useServerData<ServerRoles | null>(load, { initial: null, failure: "Failed to load the server's roles", addToast });

	const loadPermissions = useCallback(
		(roleId: string, groupKey: string | null) => remember(JSON.stringify([address, roleId, groupKey]), () => loadMcpRolePermissions(address, roleId, groupKey)),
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
