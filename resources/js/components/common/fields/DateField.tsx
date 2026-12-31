import TextField from './TextField.tsx';
import type { TextFieldProps } from './TextField.tsx';

/** Gives a date as YYYY-MM-DD, or an empty string while it is incomplete. The default limit keeps years to four digits. */
export default function DateField({ max = '9999-12-31', ...field }: TextFieldProps) {
	return <TextField type="date" max={max} {...field} />;
}
