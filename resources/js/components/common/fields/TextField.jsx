import { useId } from 'react';
import Field from './Field.jsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.js';

/** Any other input attribute, such as placeholder or onBlur, goes to the input itself. */
export default function TextField({ label, hint, value, onChange, ...input }) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<input id={id} type="text" value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT} {...input} />
		</Field>
	);
}
