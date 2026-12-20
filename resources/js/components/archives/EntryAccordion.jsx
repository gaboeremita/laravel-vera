import { Sparkles } from 'lucide-react';
import Accordion from '../common/Accordion.jsx';
import EntryFields from './EntryFields.jsx';

export default function EntryAccordion({ entry, index, isSemanticMatch, onUpdate, onDelete }) {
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
