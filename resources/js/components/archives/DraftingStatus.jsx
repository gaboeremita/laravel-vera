import { counted } from '../../utils/counted.js';
import StatusBadge from '../common/StatusBadge.jsx';

/** Where the drafting of a document's entries stands. */
export default function DraftingStatus({ status, draftCount }) {
	if (status === 'drafting') return <StatusBadge color="text-accent">Drafting</StatusBadge>;
	if (status === 'failed') return <StatusBadge color="text-danger">Failed</StatusBadge>;
	if (draftCount > 0) return <StatusBadge color="text-accent">{counted(draftCount, 'draft')} to review</StatusBadge>;
	if (status === 'drafted') return <StatusBadge>Reviewed</StatusBadge>;

	return <span className="text-fg-3 text-xs">Not drafted</span>;
}
