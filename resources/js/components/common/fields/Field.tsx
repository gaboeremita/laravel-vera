import type { ReactNode } from 'react';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.ts';

interface FieldProps {
	id: string;
	label: ReactNode;
	hint?: ReactNode;
	children: ReactNode;
}

export default function Field({ id, label, hint, children }: FieldProps) {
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
