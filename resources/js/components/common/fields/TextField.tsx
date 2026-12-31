import { useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import Field from './Field.tsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.ts';

export interface TextFieldProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
	label: ReactNode;
	hint?: ReactNode;
	value: string | number | null | undefined;
	onChange: (text: string) => void;
}

/** Any other input attribute, such as placeholder or onBlur, goes to the input itself. */
export default function TextField({ label, hint, value, onChange, ...input }: TextFieldProps) {
	const id = useId();

	return (
		<Field id={id} label={label} hint={hint}>
			<input id={id} type="text" value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_INPUT} {...input} />
		</Field>
	);
}
