import { Sparkles } from 'lucide-react';
import type { EntryRow } from '../../utils/archiveEntries.ts';
import Accordion from '../common/Accordion.tsx';
import EntryFields from './EntryFields.tsx';

interface EntryAccordionProps {
	entry: EntryRow;
	index: number;
	isSemanticMatch: boolean;
	onUpdate: (changes: Partial<EntryRow>) => void;
	onDelete: () => void;
}

export default function EntryAccordion({ entry, index, isSemanticMatch, onUpdate, onDelete }: EntryAccordionProps) {
	return (
		<Accordion
			label={`ENTRY ${index + 1}`}
			title={entry.title}
			collapsed={entry.collapsed}
			onToggle={() => onUpdate({ collapsed: !entry.collapsed })}
			onDelete={onDelete}
			badge={isSemanticMatch && <Sparkles className="w-3.5 h-3.5 text-accent" aria-label="Semantic match" />}
		>
			<EntryFields entry={entry} onChange={onUpdate} />
		</Accordion>
	);
}
