import { useId } from 'react';
import type { ReactNode } from 'react';
import Field from './Field.tsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.ts';

interface GroupedSelectProps<Option extends { id: number }> {
	options: Option[];
	groupBy: (option: Option) => string;
	optionLabel: (option: Option) => string;
	ariaLabel: string;
	emptyLabel: string;
	value: number | null | undefined;
	onChange: (id: number | null) => void;
}

interface SelectFieldProps<Value extends string> {
	label: ReactNode;
	hint?: ReactNode;
	value: Value | number | null | undefined;
	onChange: (value: Value) => void;
	children: ReactNode;
}

export function GroupedSelect<Option extends { id: number }>({ options, groupBy, optionLabel, ariaLabel, emptyLabel, value, onChange }: GroupedSelectProps<Option>) {
	const groups = Map.groupBy(options, groupBy);

	return (
		<select aria-label={ariaLabel} className={FIELD_INPUT} value={value ?? ''} onChange={(event) => onChange(event.target.value === '' ? null : Number(event.target.value))}>
			<option value="">{emptyLabel}</option>
			{Array.from(groups, ([label, entries]) => (
				<optgroup key={label} label={label}>
					{entries.map((entry) => <option key={entry.id} value={entry.id}>{optionLabel(entry)}</option>)}
				</optgroup>
			))}
		</select>
	);
}

export default function SelectField<Value extends string = string>({ label, hint, value, onChange, children }: SelectFieldProps<Value>) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<select id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value as Value)} className={FIELD_INPUT}>
				{children}
			</select>
		</Field>
	);
}
