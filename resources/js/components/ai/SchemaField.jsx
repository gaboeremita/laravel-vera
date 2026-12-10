import { useState } from 'react';
import { ExpandableContent, ExpandArrow } from '../common/Expandable.jsx';
import { FIELD_INPUT } from '../../utils/formFieldStyles.js';

function NumberField({ param, value, onChange }) {
	const hasRange = param.min !== undefined && param.max !== undefined;
	const shown = value ?? param.default ?? '';
	const limits = {
		min: param.min,
		max: param.max,
		step: param.step ?? (param.type === 'float' ? 0.1 : 1),
		onChange: ({ target }) => onChange(param.type === 'integer' ? parseInt(target.value, 10) : parseFloat(target.value)),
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

function BooleanField({ param, value, onChange }) {
	const checked = value ?? param.default ?? false;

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

function EnumField({ param, value, onChange }) {
	return (
		<select value={value ?? param.default ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT}>
			{!param.required && <option value="">— unset —</option>}
			{(param.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
		</select>
	);
}

function StringField({ param, value, onChange }) {
	return <input type="text" value={value ?? param.default ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT} />;
}

function ObjectField({ param, value, onChange }) {
	const [isOpen, setIsOpen] = useState(false);
	const config = value ?? {};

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

const INPUTS = { boolean: BooleanField, enum: EnumField, string: StringField, object: ObjectField };

/** One parameter of a model's configuration, edited by the kind of value it takes; a number when it is no other kind. */
export default function SchemaField({ param, value, onChange }) {
	const isBoolean = param.type === 'boolean';
	const Input = INPUTS[param.type] ?? NumberField;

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
