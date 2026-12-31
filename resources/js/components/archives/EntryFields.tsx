import type { EntryFields as Fields } from '../../utils/archiveEntries.ts';
import TextAreaField from '../common/fields/TextAreaField.tsx';
import TextField from '../common/fields/TextField.tsx';

/** What the user edits of an entry. `onChange` gets only the field that changed. */
export default function EntryFields({ entry, onChange }: { entry: Fields; onChange: (changes: Partial<Fields>) => void }) {
	const set = (field: keyof Fields) => (value: string) => onChange({ [field]: value });

	return (
		<>
			<TextField label="Title" value={entry.title} onChange={set('title')} maxLength={100} placeholder="e.g. The Bridge" />
			<TextAreaField label="Content" value={entry.content} onChange={set('content')} rows={5} placeholder="The lore content that will be embedded and injected into prompts..." />
			<TextField label="Keywords" hint="comma-separated" value={entry.keywords} onChange={set('keywords')} placeholder="e.g. Bridge, city, digital" />
			<TextField label="Tags" hint="comma-separated" value={entry.tags} onChange={set('tags')} placeholder="e.g. location, worldbuilding" />
		</>
	);
}
