import { skipToken } from '@reduxjs/toolkit/query/react';
import { useState } from 'react';
import { useAssistantMcpRoleIdsQuery } from '../../store/mcpConnections.ts';
import { useMcpServerRolesQuery } from '../../store/mcpServers.ts';
import type { McpServerAddress } from '../../utils/mcpConnections.ts';
import McpRoleAccordion from './McpRoleAccordion.tsx';

interface McpServerRolesProps {
	address: McpServerAddress;
	assistantId: number | null;
	isConnected: boolean;
	roleIds: string[] | null;
	onChange: (roleIds: string[]) => void;
}

/**
 * The roles of an MCP server, with the ones the assistant gets ticked.
 * `roleIds` is null until one is ticked or unticked, and the roles the
 * assistant already has there show meanwhile. `address` is read once, so
 * typing another URL or token doesn't ask the server on every key.
 */
export default function McpServerRoles({ address: currentAddress, assistantId, isConnected, roleIds, onChange }: McpServerRolesProps) {
	const [address] = useState(currentAddress);
	const [hadRoles] = useState(isConnected);

	const { mcpServerId } = address;
	const { data: roles, isLoading: areRolesLoading } = useMcpServerRolesQuery(address, { refetchOnMountOrArgChange: false });
	const saved = useAssistantMcpRoleIdsQuery(hadRoles && assistantId !== null && mcpServerId !== null ? { assistantId, mcpServerId } : skipToken);

	if (areRolesLoading || saved.isLoading) return <p className="text-fg-3 text-xs cursor-effect">Loading roles...</p>;
	if (!roles || (saved.isError && !saved.data)) return <p className="text-danger text-xs">Couldn't load the server's roles.</p>;
	if (roles.length === 0) return <p className="text-fg-3 text-xs">This server has no roles to give.</p>;

	const ticked = roleIds ?? saved.data ?? [];

	return (
		<div className="space-y-2">
			{roles.map((role) => (
				<McpRoleAccordion
					key={role.id}
					role={role}
					checked={ticked.includes(role.id)}
					onChange={(checked) => onChange(checked ? [...ticked, role.id] : ticked.filter((id) => id !== role.id))}
					address={address}
				/>
			))}
			{ticked.length === 0 && <p className="text-fg-3 text-xs">Pick at least one role.</p>}
		</div>
	);
}
