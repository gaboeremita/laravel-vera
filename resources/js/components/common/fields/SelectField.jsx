import { useId } from 'react';
import Field from './Field.jsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.js';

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
