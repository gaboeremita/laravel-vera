import { useId } from 'react';
import DateField from './DateField.jsx';
import { isBackwards, NO_PERIOD } from '../../../utils/dates.js';
import { FIELD_LABEL } from '../../../utils/formFieldStyles.js';

/** Edits a period as { start, end }, each one as DateField gives it. Any other input attribute goes to both dates. */
export default function DateRangeField({ ref, label, hint, value, onChange, ...input }) {
	const id = useId();
	const period = value ?? NO_PERIOD;

	return (
		<div role="group" aria-labelledby={id}>
			<p id={id} className={FIELD_LABEL}>
				{label}
				{hint && <span className="text-fg-3 ml-2 normal-case">{hint}</span>}
			</p>
			<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
				<DateField ref={ref} label="Start date" value={period.start} onChange={(start) => onChange({ ...period, start })} {...input} />
				<DateField label="End date" min={period.start} value={period.end} onChange={(end) => onChange({ ...period, end })} {...input} />
			</div>
			{isBackwards(period) && <p role="alert" className="text-danger text-xs mt-2">The end date is before the start date.</p>}
		</div>
	);
}
