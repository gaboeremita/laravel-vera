import { useState } from 'react';
import { settingsOf } from '../../utils/providerPayloads.ts';
import type { EditedSchemaField } from '../../utils/providerPayloads.ts';
import FormOrJson from './FormOrJson.tsx';
import SchemaField from './SchemaField.tsx';

interface SchemaFormProps {
	schema: EditedSchemaField[];
	config: object | string | null | undefined;
	onChange: (config: object | null) => void;
}

const isConfig = (parsed: unknown): parsed is object | null => typeof parsed === 'object';

/** The settings a schema describes. A setting left empty is not kept. */
export default function SchemaForm({ schema, config, onChange }: SchemaFormProps) {
	const [advancedOpen, setAdvancedOpen] = useState(false);
	const settings = settingsOf(config);
	const advanced = schema.filter((param) => param.section === 'advanced');
	const primary = schema.filter((param) => !advanced.includes(param));

	const changeSetting = (name: string, value: unknown) => {
		const { [name]: _previous, ...others } = settings;
		onChange(value === undefined ? others : { ...settings, [name]: value });
	};

	const fieldsFor = (params: EditedSchemaField[]) => params.map((param) => (
		<SchemaField key={param.name} param={param} value={settings[param.name]} onChange={(value) => changeSetting(param.name, value)} />
	));

	return (
		<FormOrJson value={config ?? {}} accepts={isConfig} error="Invalid JSON" rows={6} onChange={onChange}>
			<div className="space-y-3">
				{fieldsFor(primary)}
				{advanced.length > 0 && (
					<div className="border-t border-line-1 pt-3">
						<button
							type="button"
							onClick={() => setAdvancedOpen(!advancedOpen)}
							className="flex items-center gap-2 text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase cursor-pointer hover:text-accent transition-colors"
						>
							<span>{advancedOpen ? '▼' : '▶'}</span>
							Advanced
						</button>
						{advancedOpen && <div className="space-y-3 mt-3">{fieldsFor(advanced)}</div>}
					</div>
				)}
			</div>
		</FormOrJson>
	);
}
