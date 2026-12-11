import { useId } from 'react';
import { FIELD_INPUT, FIELD_LABEL } from '../../utils/formFieldStyles.js';

function Field({ id, label, hint, children }) {
	return (
		<div>
			<label htmlFor={id} className={FIELD_LABEL}>
				{label}
				{hint && <span className="text-fg-3 ml-2 normal-case">{hint}</span>}
			</label>
			{children}
		</div>
	);
}

/** Any other input attribute, such as placeholder or onBlur, goes to the input itself. */
export function TextField({ label, hint, value, onChange, ...input }) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<input id={id} type="text" value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT} {...input} />
		</Field>
	);
}

/** Gives a number, or null while it is empty. Scrolling over it doesn't change it. */
export function NumberField({ onChange, ...field }) {
	return <TextField type="number" onWheel={(event) => event.target.blur()} onChange={(text) => onChange(text === '' ? null : Number(text))} {...field} />;
}

export function TextAreaField({ label, hint, value, onChange, monospace = false, ...textarea }) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<textarea
				id={id}
				value={value ?? ''}
				onChange={(event) => onChange(event.target.value)}
				rows={3}
				className={`${FIELD_INPUT} resize-none ${monospace ? 'font-mono text-xs' : ''}`}
				{...textarea}
			/>
		</Field>
	);
}

/** Edits a JSON object as text. The value is the saved object, or the text being typed. */
export function JsonField({ value, ...field }) {
	const isEmpty = !value || Object.keys(value).length === 0;
	const text = typeof value === 'string' ? value : isEmpty ? '' : JSON.stringify(value, null, 2);

	return <TextAreaField value={text} rows={4} monospace placeholder="{}" {...field} />;
}

export function SelectField({ label, hint, value, onChange, children }) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<select id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT}>
				{children}
			</select>
		</Field>
	);
}

export function CheckboxField({ label, checked, onChange }) {
	return (
		<label className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase flex items-center gap-2 cursor-pointer w-fit">
			<input type="checkbox" checked={!!checked} onChange={(event) => onChange(event.target.checked)} className="accent-accent" />
			{label}
		</label>
	);
}

export function SaveButton({ onClick, disabled, className, children }) {
	return (
		<button
			type="button"
			onClick={onClick}
			disabled={disabled}
			className={`text-[0.75rem] tracking-[0.1em] py-2 transition-colors ${disabled ? 'bg-bg-3 text-fg-3 cursor-default' : 'button-success cursor-pointer'} ${className}`}
		>
			{children}
		</button>
	);
}

/** The buttons that end a form inside an editor. A form that can't be cancelled only saves. */
export function FormActions({ saveLabel, canSave, onSave, onCancel = null }) {
	return (
		<div className="flex justify-end gap-3">
			{onCancel && <button type="button" onClick={onCancel} className="text-fg-3 text-[0.7rem] tracking-[0.1em] px-4 py-1.5 cursor-pointer hover:text-fg-1 transition-colors">CANCEL</button>}
			<button type="button" onClick={onSave} disabled={!canSave} className={`text-[0.7rem] tracking-[0.1em] px-4 py-1.5 transition-colors ${canSave ? 'button-success cursor-pointer' : 'bg-bg-3 text-fg-3 cursor-default'}`}>
				{saveLabel}
			</button>
		</div>
	);
}
