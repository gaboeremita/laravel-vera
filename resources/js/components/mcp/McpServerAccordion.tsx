import useLoadCache from '../../hooks/useLoadCache.ts';
import type { EditedMcpServer } from '../../hooks/useMcpServers.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import Accordion from '../common/Accordion.tsx';
import { SaveButton } from '../common/FormButtons.tsx';
import TextField from '../common/fields/TextField.tsx';
import { describeMcpOffers, movesToAnotherHost } from '../../utils/mcpConnections.ts';
import type { McpConnection } from '../../utils/mcpConnections.ts';
import McpServerRoleChecklist from './McpServerRoleChecklist.tsx';

interface McpServerAccordionProps {
	server: EditedMcpServer;
	onUpdate: (changes: Partial<EditedMcpServer>) => void;
	onSave: () => void;
	onDelete: () => void;
	assistantId?: number | string | null;
	assistantName?: string | null;
	onConnectionChange: (changes: Partial<McpConnection>) => void;
	lacksRoles?: boolean;
	addToast: AddToast;
}

/**
 * One MCP server: its name, the address of its MCP endpoint, its token and,
 * once saved, what it offers. Given an assistant's name, it
 * also sets whether that assistant is connected to the server and with which
 * roles, which saving the server applies; it can't be saved while the
 * assistant is to be connected without a role.
 */
export default function McpServerAccordion({ server, onUpdate, onSave, onDelete, assistantId = null, assistantName = null, onConnectionChange, lacksRoles = false, addToast }: McpServerAccordionProps) {
	const remember = useLoadCache();
	const isMoving = movesToAnotherHost(server);
	const keepsToken = server.has_token && !isMoving;

	return (
		<Accordion
			label="MCP SERVER"
			title={server.name}
			collapsed={server.collapsed}
			onToggle={() => onUpdate({ collapsed: !server.collapsed })}
			onDelete={onDelete}
		>
			<TextField label="Name" value={server.name} onChange={(name) => onUpdate({ name })} placeholder="Adventure Works" />
			<TextField label="URL" value={server.url} onChange={(url) => onUpdate({ url })} placeholder="http://localhost:3000/mcp" />
			<TextField
				type="password"
				label="Token"
				hint={keepsToken && <span className="text-success">● set</span>}
				value={server.token}
				onChange={(token) => onUpdate({ token })}
				placeholder={keepsToken ? '••••••••  (leave blank to keep current)' : 'The token the server gave you, if it needs one'}
			/>
			{isMoving && (
				<p className="text-[0.75rem] text-fg-2">
					This address is on another host or port. Saving it disconnects every assistant from the server and leaves out the saved token.
				</p>
			)}
			{server.offers.length > 0 && <p className="text-fg-3 text-xs">Offers {describeMcpOffers(server.offers)}</p>}
			{assistantName !== null && (
				<McpServerRoleChecklist
					server={server}
					label={server.connected ? `Connected to ${assistantName}` : `Connect ${assistantName} to MCP`}
					assistantId={assistantId}
					isConnected={server.connected}
					value={server.connection}
					onChange={onConnectionChange}
					remember={remember}
					addToast={addToast}
				/>
			)}
			<div className="flex justify-end">
				<SaveButton onClick={onSave} disabled={server.saving || lacksRoles || !server.name.trim() || !server.url.trim()} className="px-6">
					{server.saving ? 'SAVING...' : 'SAVE MCP SERVER'}
				</SaveButton>
			</div>
		</Accordion>
	);
}
