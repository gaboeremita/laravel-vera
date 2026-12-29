import TextAreaField from './TextAreaField.jsx';

/** Edits a JSON object as text. The value is the saved object, or the text being typed. */
export default function JsonField({ value, ...field }) {
	const isEmpty = !value || Object.keys(value).length === 0;
	const text = typeof value === 'string' ? value : isEmpty ? '' : JSON.stringify(value, null, 2);

	return <TextAreaField value={text} rows={4} monospace placeholder="{}" {...field} />;
}
