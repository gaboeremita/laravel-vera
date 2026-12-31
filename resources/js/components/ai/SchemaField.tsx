import { useState } from 'react';
import type { ChangeEvent, ComponentType } from 'react';
import { ExpandableContent, ExpandArrow } from '../common/Expandable.tsx';
import { FIELD_INPUT } from '../../utils/formFieldStyles.ts';
import { settingsOf } from '../../utils/providerPayloads.ts';
import type { EditedSchemaField, SchemaFieldType } from '../../utils/providerPayloads.ts';

interface SchemaFieldProps {
	param: EditedSchemaField;
	value: unknown;
	onChange: (value: unknown) => void;
}

/** What a text or number input shows for a setting, or for the default when it isn't set. */
function shownValue(value: unknown, param: EditedSchemaField) {
	const shown = value ?? param.default;
	return typeof shown === 'string' || typeof shown === 'number' ? shown : '';
}

function NumberField({ param, value, onChange }: SchemaFieldProps) {
	const hasRange = param.min !== undefined && param.max !== undefined;
	const shown = shownValue(value, param);
	const limits = {
		min: param.min,
		max: param.max,
		step: param.step ?? (param.type === 'float' ? 0.1 : 1),
		onChange: ({ target }: ChangeEvent<HTMLInputElement>) => onChange(param.type === 'integer' ? parseInt(target.value, 10) : parseFloat(target.value)),
	};

	return (
		<div className="space-y-1">
			<input type="number" value={shown} className={FIELD_INPUT} {...limits} />
			{hasRange && (
				<>
					<input type="range" value={shown === '' ? param.min : shown} className="w-full accent-[var(--color-accent)]" {...limits} />
					<div className="flex justify-between text-fg-3 text-[0.6rem] tracking-[0.05em]">
						<span>{param.min}</span>
						<span>{param.max}</span>
					</div>
				</>
			)}
		</div>
	);
}

function BooleanField({ param, value, onChange }: SchemaFieldProps) {
	const checked = Boolean(value ?? param.default);

	return (
		<button
			type="button"
			onClick={() => onChange(!checked)}
			className={`px-3 py-1 text-[0.7rem] tracking-[0.1em] border transition-colors cursor-pointer ${checked ? 'border-success text-success bg-success/10' : 'border-line-1 text-fg-3'}`}
		>
			{checked ? 'ON' : 'OFF'}
		</button>
	);
}

function EnumField({ param, value, onChange }: SchemaFieldProps) {
	return (
		<select value={shownValue(value, param)} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT}>
			{!param.required && <option value="">— unset —</option>}
			{(param.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
		</select>
	);
}

function StringField({ param, value, onChange }: SchemaFieldProps) {
	return <input type="text" value={shownValue(value, param)} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT} />;
}

function ObjectField({ param, value, onChange }: SchemaFieldProps) {
	const [isOpen, setIsOpen] = useState(false);
	const config = settingsOf(value);

	return (
		<div className="border border-line-1 w-full">
			<button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-bg-1 transition-colors cursor-pointer">
				<ExpandArrow isOpen={isOpen} />
				<span className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">{param.name}</span>
			</button>

			<ExpandableContent isOpen={isOpen} className="px-3 pb-3 space-y-3 border-t border-line-1 pt-3">
				{(param.children ?? []).map((child) => (
					<SchemaField key={child.name} param={child} value={config[child.name]} onChange={(childValue) => onChange({ ...config, [child.name]: childValue })} />
				))}
			</ExpandableContent>
		</div>
	);
}

const INPUTS: Partial<Record<SchemaFieldType, ComponentType<SchemaFieldProps>>> = { boolean: BooleanField, enum: EnumField, string: StringField, object: ObjectField };

/** One parameter of a model's configuration, edited by the kind of value it takes; a number when it is no other kind. */
export default function SchemaField({ param, value, onChange }: SchemaFieldProps) {
	const isBoolean = param.type === 'boolean';
	const Input = (param.type && INPUTS[param.type]) ?? NumberField;

	return (
		<div className={`flex gap-2 mb-1 ${isBoolean ? 'flex-row items-center' : 'flex-col items-start'}`}>
			<span className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase">
				{param.name}
				{param.required && <span className="text-danger ml-1">*</span>}
				{!param.required && !isBoolean && <span className="text-fg-3 ml-2 normal-case">optional</span>}
			</span>
			<Input param={param} value={value} onChange={onChange} />
		</div>
	);
}
