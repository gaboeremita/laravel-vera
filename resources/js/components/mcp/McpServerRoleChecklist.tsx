import { useCallback, useState } from 'react';
import type { LoadOnce } from '../../hooks/useLoadCache.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { loadMcpServerOffers, loadMcpServerRoles, mcpServerAddress } from '../../utils/mcpConnections.ts';
import type { McpConnection, McpOffer, McpServerAddress, McpServerForm } from '../../utils/mcpConnections.ts';
import { failureReason } from '../../utils/reportChange.ts';
import CheckboxField from '../common/fields/CheckboxField.tsx';
import McpServerRoles from './McpServerRoles.tsx';

interface McpServerRoleChecklistProps {
	server: McpServerForm & { offers?: McpOffer[] };
	label: string;
	assistantId: number | string | null;
	isConnected: boolean;
	value: McpConnection;
	onChange: (changes: Partial<McpConnection>) => void;
	remember: LoadOnce;
	addToast: AddToast;
}

/**
 * Whether the assistant is connected to one MCP server, and with which of its
 * roles when it gives roles. Ticking the box asks the server what it offers,
 * and its roles if it gives them, with the URL and token `server` has right
 * now, and unticks itself when the server can't be read. `value` is
 * `{ wanted, roleIds, needsRoles }`, and `onChange` gets the part that changed.
 * `remember` is the useLoadCache of whatever opens and closes around this.
 */
export default function McpServerRoleChecklist({ server, label, assistantId, isConnected, value, onChange, remember, addToast }: McpServerRoleChecklistProps) {
	const [isReaching, setIsReaching] = useState(false);
	const address = mcpServerAddress(server, isConnected);
	const loadRoles = useCallback((from: McpServerAddress) => remember(JSON.stringify([from]), () => loadMcpServerRoles(from)), [remember]);
	const showsRoles = value.needsRoles ?? server.offers?.includes('administration');

	const tick = async (wanted: boolean) => {
		onChange({ wanted });
		if (!wanted || isConnected) return;
		setIsReaching(true);
		try {
			const needsRoles = (await remember(JSON.stringify(['offers', address]), () => loadMcpServerOffers(address))).includes('administration');
			if (needsRoles) await loadRoles(address);
			onChange({ needsRoles });
		} catch (error) {
			addToast(failureReason(error, `Couldn't reach ${server.url}`), 'error');
			onChange({ wanted: false });
		} finally {
			setIsReaching(false);
		}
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
					loadRoles={loadRoles}
					remember={remember}
					addToast={addToast}
				/>
			)}
		</div>
	);
}
