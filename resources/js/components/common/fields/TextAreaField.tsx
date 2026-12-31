import { useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import Field from './Field.tsx';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.ts';

export interface TextAreaFieldProps extends Omit<ComponentProps<'textarea'>, 'value' | 'onChange'> {
	label: ReactNode;
	hint?: ReactNode;
	value: string | null | undefined;
	onChange: (text: string) => void;
	monospace?: boolean;
}

export default function TextAreaField({ label, hint, value, onChange, monospace = false, ...textarea }: TextAreaFieldProps) {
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
