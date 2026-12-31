import { withoutUids } from '../../utils/providerPayloads.ts';
import type { EditedSchemaField } from '../../utils/providerPayloads.ts';
import FormOrJson from './FormOrJson.tsx';
import SchemaFieldEditor from './SchemaFieldEditor.tsx';

interface SchemaEditorProps {
	schema: EditedSchemaField[] | null | undefined;
	onChange: (schema: EditedSchemaField[]) => void;
	nested?: boolean;
}

const isSchema = (parsed: unknown): parsed is EditedSchemaField[] => Array.isArray(parsed);

const emptyField = (): EditedSchemaField => ({
	uid: crypto.randomUUID(),
	name: '',
	type: 'string',
	required: false,
	section: 'primary',
});

/** The fields of a settings schema. A nested schema, for the fields of an object, has no JSON view or sections of its own. */
export default function SchemaEditor({ schema, onChange, nested = false }: SchemaEditorProps) {
	const fields = Array.isArray(schema) ? schema : [];

	const form = (
		<div className="space-y-2">
			{fields.map((field, index) => (
				<SchemaFieldEditor
					key={field.uid ?? index}
					field={field}
					onChange={(updated) => onChange(fields.map((current, i) => (i === index ? updated : current)))}
					onRemove={() => onChange(fields.filter((_, i) => i !== index))}
					showSection={!nested}
				/>
			))}
			<button
				type="button"
				onClick={() => onChange([...fields, emptyField()])}
				className="w-full text-[0.65rem] tracking-[0.1em] py-2 border border-dashed border-line-1 text-fg-3 cursor-pointer hover:border-accent/50 hover:text-accent transition-colors"
			>
				+ ADD FIELD
			</button>
		</div>
	);

	if (nested) return form;

	return (
		<FormOrJson value={withoutUids(fields)} accepts={isSchema} error="Must be a valid JSON array" rows={8} onChange={onChange}>
			{form}
		</FormOrJson>
	);
}
