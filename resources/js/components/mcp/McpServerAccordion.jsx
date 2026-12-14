import Accordion from '../common/Accordion.jsx';
import { CheckboxField, SaveButton, TextField } from '../common/FormFields.jsx';

/**
 * One MCP server: its name, address and token. Given an assistant's name, it
 * also switches whether that assistant is connected to the server.
 */
export default function McpServerAccordion({ server, onUpdate, onSave, onDelete, assistantName = null, onToggleConnection }) {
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
				<CheckboxField
					label={server.connecting ? 'Connecting...' : `Connected to ${assistantName}`}
					checked={server.connected}
					onChange={(connected) => { if (!server.connecting) onToggleConnection(connected); }}
				/>
			)}
			<div className="flex justify-end">
				<SaveButton onClick={onSave} disabled={server.saving || !server.name.trim() || !server.url.trim()} className="px-6">
					{server.saving ? 'SAVING...' : 'SAVE MCP SERVER'}
				</SaveButton>
			</div>
		</Accordion>
	);
}
