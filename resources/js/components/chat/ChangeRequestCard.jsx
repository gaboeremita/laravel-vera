import { changedRowCount, describeChange, isWaiting } from '../../utils/changeRequests.js';
import ActionCard from '../common/ActionCard.jsx';
import CodeBlock from '../common/CodeBlock.jsx';
import CollapsibleSection from '../common/CollapsibleSection.jsx';
import ChangeRequestRows from './ChangeRequestRows.jsx';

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
export default function ChangeRequestCard({ change, loadRows, disabled, isAnswering, onAnswer, addToast }) {
	return (
		<ActionCard
			label="A REQUEST"
			title={change.reason}
			description={describeChange(change)}
			status={STATUSES[change.status]}
			error={change.error}
			initiallyCollapsed={!isWaiting(change)}
			buttons={isWaiting(change) && (
				<>
					<button type="button" onClick={() => onAnswer(true)} disabled={disabled} className="button-primary text-[0.7rem]">{isAnswering ? 'SENDING...' : 'APPROVE'}</button>
					<button type="button" onClick={() => onAnswer(false)} disabled={disabled} className="button-danger text-[0.7rem]">DENY</button>
				</>
			)}
		>
			{change.status === 'outdated' && <p className="text-warning text-xs">The rows changed after you saw them, so nothing was done. This is what it would change now.</p>}
			<CollapsibleSection title="Rows">
				<ChangeRequestRows key={change.version} loadRows={loadRows} total={changedRowCount(change)} generated={change.generated} addToast={addToast} />
			</CollapsibleSection>
			{change.payload.sql && (
				<CollapsibleSection title="SQL">
					<CodeBlock wraps language="sql">{change.payload.sql}</CodeBlock>
				</CollapsibleSection>
			)}
		</ActionCard>
	);
}
