import TextAreaField from './TextAreaField.tsx';
import type { TextAreaFieldProps } from './TextAreaField.tsx';

interface JsonFieldProps extends Omit<TextAreaFieldProps, 'value'> {
	value: object | string | null | undefined;
}

/** Edits a JSON object as text. The value is the saved object, or the text being typed. */
export default function JsonField({ value, ...field }: JsonFieldProps) {
	const isEmpty = !value || Object.keys(value).length === 0;
	const text = typeof value === 'string' ? value : isEmpty ? '' : JSON.stringify(value, null, 2);

	return <TextAreaField value={text} rows={4} monospace placeholder="{}" {...field} />;
}
