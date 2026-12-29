import TextField from './TextField.jsx';

/** Gives a number, or null while it is empty. Scrolling over it doesn't change it. */
export default function NumberField({ onChange, ...field }) {
	return <TextField type="number" onWheel={(event) => event.target.blur()} onChange={(text) => onChange(text === '' ? null : Number(text))} {...field} />;
}
