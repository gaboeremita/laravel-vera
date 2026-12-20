import useLoadCache from '../../hooks/useLoadCache.js';
import Accordion from '../common/Accordion.jsx';
import { SaveButton } from '../common/FormButtons.jsx';
import TextField from '../common/fields/TextField.jsx';
import McpServerRoleChecklist from './McpServerRoleChecklist.jsx';

/**
 * One MCP server: its name, address and token. Given an assistant's name, it
 * also sets whether that assistant is connected to the server and with which
 * roles, which saving the server applies; it can't be saved while the
 * assistant is to be connected without a role.
 */
export default function McpServerAccordion({ server, onUpdate, onSave, onDelete, assistantId = null, assistantName = null, onConnectionChange, lacksRoles = false, addToast }) {
	const remember = useLoadCache();

	return (
		<Accordion
			label="MCP SERVER"
			title={server.name}
			collapsed={server.collapsed}
			onToggle={() => onUpdate({ collapsed: !server.collapsed })}
			onDelete={onDelete}
		>
			<TextField label="Name" value={server.name} onChange={(name) => onUpdate({ name })} placeholder="Adventure Works" />
			<TextField label="URL" value={server.url} onChange={(url) => onUpdate({ url })} placeholder="http://localhost:3000" />
			<TextField
				type="password"
				label="Token"
				hint={server.has_token && <span className="text-success">● set</span>}
				value={server.token}
				onChange={(token) => onUpdate({ token })}
				placeholder={server.has_token ? '••••••••  (leave blank to keep current)' : 'The client token the server gave you'}
			/>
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
