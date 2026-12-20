import { FIELD_LABEL } from '../../../utils/formFieldStyles.js';

export default function Field({ id, label, hint, children }) {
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
