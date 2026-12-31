import { useState } from 'react';
import { useLazyMcpServerOffersQuery, useLazyMcpServerRolesQuery } from '../../store/mcpServers.ts';
import { mcpServerAddress } from '../../utils/mcpConnections.ts';
import type { McpConnection, McpOffer, McpServerForm } from '../../utils/mcpConnections.ts';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import McpServerRoles from './McpServerRoles.tsx';

interface McpServerRoleChecklistProps {
	server: McpServerForm & { offers?: McpOffer[] };
	label: string;
	assistantId: number | null;
	isConnected: boolean;
	value: McpConnection;
	onChange: (changes: Partial<McpConnection>) => void;
}

/**
 * Whether the assistant is connected to one MCP server, and with which of its
 * roles when it gives roles. Ticking the box asks the server what it offers,
 * and its roles if it gives them, with the URL and token `server` has right
 * now, and unticks itself when the server can't be read. `value` is
 * `{ wanted, roleIds, needsRoles }`, and `onChange` gets the part that changed.
 */
export default function McpServerRoleChecklist({ server, label, assistantId, isConnected, value, onChange }: McpServerRoleChecklistProps) {
	const [askOffers] = useLazyMcpServerOffersQuery();
	const [askRoles] = useLazyMcpServerRolesQuery();
	const [isReaching, setIsReaching] = useState(false);
	const address = mcpServerAddress(server, isConnected);
	const showsRoles = value.needsRoles ?? server.offers?.includes('administration');

	const tick = async (wanted: boolean) => {
		onChange({ wanted });
		if (!wanted || isConnected) return;
		setIsReaching(true);
		const { data: offers, isSuccess } = await askOffers(address, true);
		const needsRoles = offers?.includes('administration') ?? false;
		const isReadable = isSuccess && (!needsRoles || (await askRoles(address, true)).isSuccess);
		onChange(isReadable ? { needsRoles } : { wanted: false });
		setIsReaching(false);
	};

	return (
		<div className="space-y-3">
			<CheckboxField label={label} checked={value.wanted} onChange={(wanted) => void tick(wanted)} />
			{isReaching && <p className="text-fg-3 text-xs cursor-effect">Reaching the server...</p>}
			{value.wanted && !isReaching && showsRoles && (
				<McpServerRoles
					address={address}
					assistantId={assistantId}
					isConnected={isConnected}
					roleIds={value.roleIds}
					onChange={(roleIds) => onChange({ roleIds, needsRoles: true })}
				/>
			)}
		</div>
	);
}
