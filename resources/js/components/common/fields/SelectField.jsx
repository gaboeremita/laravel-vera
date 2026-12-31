import { useId } from 'react';
import Field from './Field.jsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.js';

export function GroupedSelect({ options, groupBy, optionLabel, ariaLabel, emptyLabel, value, onChange }) {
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

export default function SelectField({ label, hint, value, onChange, children }) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<select id={id} value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT}>
				{children}
			</select>
		</Field>
	);
}
