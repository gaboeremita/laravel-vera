import { useState } from 'react';
import useLoadCache from '../../hooks/useLoadCache.js';
import Accordion from '../common/Accordion.jsx';
import StatusBadge from '../common/StatusBadge.jsx';
import McpServerRoleChecklist from './McpServerRoleChecklist.jsx';

/** One of the user's MCP servers on an assistant's form. Nothing is asked of the server until it's opened. */
export default function McpServerConnectionAccordion({ server, ...connection }) {
	const [collapsed, setCollapsed] = useState(true);
	const remember = useLoadCache();

	return (
		<Accordion
			label={server.name.toUpperCase()}
			title={null}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={connection.isConnected && <StatusBadge>connected</StatusBadge>}
		>
			<McpServerRoleChecklist server={server} label="Connect to this server" remember={remember} {...connection} />
		</Accordion>
	);
}
