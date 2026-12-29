import { useState } from 'react';
import { changedRowCount, describeMcpAction, isWaiting } from '../../utils/mcpActions.js';
import Accordion from '../common/Accordion.jsx';
import CodeBlock from '../common/CodeBlock.jsx';
import CollapsibleSection from '../common/CollapsibleSection.jsx';
import StatusBadge from '../common/StatusBadge.jsx';
import McpActionRows from './McpActionRows.jsx';

const STATUSES = {
	pending: { label: 'waiting for you', color: 'text-accent' },
	outdated: { label: 'waiting for you', color: 'text-accent' },
	approved: { label: 'approved', color: 'text-accent' },
	done: { label: 'done', color: 'text-success' },
	denied: { label: 'denied', color: 'text-fg-3' },
	canceled: { label: 'canceled', color: 'text-fg-3' },
	failed: { label: 'failed', color: 'text-danger' },
};

/** A change the assistant asks for: why, what it does and the rows it changes, to approve or deny. */
export default function McpActionCard({ action, loadRows, disabled, isAnswering, onAnswer, addToast }) {
	const [collapsed, setCollapsed] = useState(!isWaiting(action));
	const { label, color } = STATUSES[action.status];

	return (
		<Accordion
			label="A REQUEST"
			title={action.reason}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={<StatusBadge color={color}>{label}</StatusBadge>}
		>
			<p className="text-fg-1 text-sm">{action.reason}</p>
			<p className="text-fg-2 text-xs">{describeMcpAction(action)}</p>
			{action.status === 'outdated' && <p className="text-warning text-xs">The rows changed after you saw them, so nothing was done. This is what it would change now.</p>}
			{action.error && <p className="text-danger text-xs">{action.error}</p>}
			<CollapsibleSection title="Rows">
				<McpActionRows key={action.version} loadRows={loadRows} total={changedRowCount(action)} generated={action.generated} addToast={addToast} />
			</CollapsibleSection>
			{action.payload.sql && (
				<CollapsibleSection title="SQL">
					<CodeBlock wraps language="sql">{action.payload.sql}</CodeBlock>
				</CollapsibleSection>
			)}
			{isWaiting(action) && (
				<div className="flex items-center gap-3">
					<button type="button" onClick={() => onAnswer(true)} disabled={disabled} className="button-primary text-[0.7rem]">{isAnswering ? 'SENDING...' : 'APPROVE'}</button>
					<button type="button" onClick={() => onAnswer(false)} disabled={disabled} className="button-danger text-[0.7rem]">DENY</button>
				</div>
			)}
		</Accordion>
	);
}
