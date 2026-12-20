import { Sparkles } from 'lucide-react';
import Accordion from '../common/Accordion.jsx';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import TextField from '../common/fields/TextField.jsx';

export default function EntryAccordion({ entry, index, isSemanticMatch, onUpdate, onDelete }) {
	const set = (field) => (value) => onUpdate({ [field]: value });

	return (
		<Accordion
			label={`ENTRY ${index + 1}`}
			title={entry.title}
			collapsed={entry.collapsed}
			onToggle={() => onUpdate({ collapsed: !entry.collapsed })}
			onDelete={onDelete}
			badge={isSemanticMatch && <Sparkles className="w-3.5 h-3.5 text-accent" aria-label="Semantic match" />}
		>
			<TextField label="Title" value={entry.title} onChange={set('title')} maxLength={100} placeholder="e.g. The Bridge" />
			<TextAreaField label="Content" value={entry.content} onChange={set('content')} rows={5} placeholder="The lore content that will be embedded and injected into prompts..." />
			<TextField label="Keywords" hint="comma-separated" value={entry.keywords} onChange={set('keywords')} placeholder="e.g. Bridge, city, digital" />
			<TextField label="Tags" hint="comma-separated" value={entry.tags} onChange={set('tags')} placeholder="e.g. location, worldbuilding" />
		</Accordion>
	);
}
