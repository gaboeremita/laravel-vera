import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ExpandableContent, ExpandArrow } from '../common/Expandable.tsx';
import SelectField from '../common/fields/SelectField.tsx';
import TextField from '../common/fields/TextField.tsx';
import Toggle from '../common/fields/Toggle.tsx';
import { FIELD_INPUT, FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import type { EditedSchemaField, SchemaFieldType } from '../../utils/providerPayloads.ts';
import SchemaEditor from './SchemaEditor.tsx';

interface SchemaFieldEditorProps {
	field: EditedSchemaField;
	onChange: (field: EditedSchemaField) => void;
	onRemove: () => void;
	showSection: boolean;
}

const TYPES: SchemaFieldType[] = ['string', 'integer', 'float', 'boolean', 'enum', 'object'];
const SECTIONS = ['primary', 'advanced'];

const optionsOf = (values: string[]) => values.map((value) => <option key={value} value={value}>{value}</option>);
const numberFrom = (text: string) => (text === '' ? undefined : Number(text));

/** The values an enum field can take; Enter adds the typed one. */
function EnumOptions({ options, onChange }: { options: string[]; onChange: (options: string[]) => void }) {
	const addTyped = (event: KeyboardEvent<HTMLInputElement>) => {
		const option = event.currentTarget.value.trim();
		if (event.key !== 'Enter' || !option) return;
		event.preventDefault();
		event.currentTarget.value = '';
		if (!options.includes(option)) onChange([...options, option]);
	};

	return (
		<div>
			<p className={FIELD_LABEL}>Options</p>
			<div className="flex flex-wrap gap-1 mb-2 min-h-[1.5rem]">
				{options.map((option) => (
					<span key={option} className="flex items-center gap-1 bg-accent/10 border border-accent/30 text-accent text-[0.65rem] tracking-[0.05em] px-2 py-1">
						{option}
						<button type="button" aria-label={`Remove ${option}`} onClick={() => onChange(options.filter((candidate) => candidate !== option))} className="text-danger cursor-pointer hover:text-danger/70 transition-colors leading-none ml-1">
							✕
						</button>
					</span>
				))}
			</div>
			<input type="text" aria-label="New option" onKeyDown={addTyped} className={FIELD_INPUT} placeholder="Type a value and press Enter to add" />
		</div>
	);
}

export default function SchemaFieldEditor({ field, onChange, onRemove, showSection }: SchemaFieldEditorProps) {
	const [isOpen, setIsOpen] = useState(false);
	const set = <Key extends keyof EditedSchemaField>(key: Key) => (value: EditedSchemaField[Key]) => onChange({ ...field, [key]: value });
	const isNumber = field.type === 'integer' || field.type === 'float';
	const isRequired = field.required ?? false;

	return (
		<div className="border border-line-1">
			<div onClick={() => setIsOpen(!isOpen)} className="w-full px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-bg-1 transition-colors">
				<div className="flex items-center gap-3">
					<ExpandArrow isOpen={isOpen} />
					<span className="text-accent text-sm truncate max-w-xs">{field.name || 'Untitled'}</span>
					<span className="text-fg-3 text-[0.6rem] tracking-[0.15em] uppercase">{field.type ?? 'string'}</span>
					{isRequired && <span className="text-warning text-[0.6rem] tracking-[0.1em] uppercase">required</span>}
				</div>
				<button
					type="button"
					onClick={(event) => {
						event.stopPropagation();
						onRemove();
					}}
					className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger/70 transition-colors"
				>
					DELETE
				</button>
			</div>

			<ExpandableContent isOpen={isOpen} className="pl-8 pr-4 pb-4 space-y-3">
				<TextField label="Name" value={field.name} onChange={set('name')} placeholder="e.g. max_tokens" />

				<div className="flex gap-3 *:flex-1">
					<SelectField label="Type" value={field.type ?? 'string'} onChange={set('type')}>{optionsOf(TYPES)}</SelectField>
					{showSection && <SelectField label="Section" value={field.section ?? 'primary'} onChange={set('section')}>{optionsOf(SECTIONS)}</SelectField>}
				</div>

				<div className="flex gap-3 *:flex-1">
					<TextField label="Default" hint="optional" value={typeof field.default === 'boolean' ? String(field.default) : field.default} onChange={set('default')} placeholder="leave blank for none" />
					<div>
						<p className={FIELD_LABEL}>Required?</p>
						<div className="flex items-center gap-3 h-[38px]">
							<Toggle checked={isRequired} onChange={() => set('required')(!isRequired)} />
							<span className={`text-[0.65rem] tracking-[0.1em] uppercase ${isRequired ? 'text-accent' : 'text-fg-3'}`}>{isRequired ? 'Yes' : 'No'}</span>
						</div>
					</div>
				</div>

				{isNumber && (
					<div className="flex gap-3 *:flex-1">
						<TextField type="number" label="Min" hint="optional" value={field.min} onChange={(text) => set('min')(numberFrom(text))} placeholder="no minimum" />
						<TextField type="number" label="Max" hint="optional" value={field.max} onChange={(text) => set('max')(numberFrom(text))} placeholder="no maximum" />
					</div>
				)}

				{field.type === 'enum' && <EnumOptions options={field.options ?? []} onChange={set('options')} />}

				{field.type === 'object' && (
					<div className="border-l-2 border-line-1 pl-3">
						<p className={FIELD_LABEL}>Children</p>
						<SchemaEditor schema={field.children ?? []} onChange={set('children')} nested />
					</div>
				)}
			</ExpandableContent>
		</div>
	);
}
