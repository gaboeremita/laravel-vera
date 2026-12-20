import { useId } from 'react';
import Field from './Field.jsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.js';

export default function TextAreaField({ label, hint, value, onChange, monospace = false, ...textarea }) {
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
