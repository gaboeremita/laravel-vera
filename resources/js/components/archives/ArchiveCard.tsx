import type { ArchiveSummary } from '../../types/archives.ts';
import { counted } from '../../utils/counted.ts';
import CardActions from '../common/CardActions.tsx';

export default function ArchiveCard({ archive, onEdit, onDelete }: { archive: ArchiveSummary; onEdit: () => void; onDelete: () => void }) {
	const { name, description, entryCount, documentCount, assistantNames } = archive;

	return (
		<div className="border border-line-1 bg-bg-1 flex flex-col overflow-hidden rounded-md">
			<div className="p-4 flex-1">
				<p className="text-accent text-sm tracking-[0.05em] font-medium truncate">{name}</p>
				<p className="text-fg-3 text-xs mt-2 line-clamp-3">{description}</p>
				<p className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase mt-3">{counted(entryCount, 'entry', 'entries')} · {counted(documentCount, 'document')}</p>
				<p className="text-fg-3 text-xs mt-2 line-clamp-2">{assistantNames.length > 0 ? `Used by ${assistantNames.join(', ')}` : 'No assistant uses it'}</p>
			</div>
			<CardActions onEdit={onEdit} onDelete={onDelete} />
		</div>
	);
}
