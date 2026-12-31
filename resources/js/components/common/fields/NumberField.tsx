import TextField from './TextField.tsx';
import type { TextFieldProps } from './TextField.tsx';

interface NumberFieldProps extends Omit<TextFieldProps, 'onChange'> {
	onChange: (number: number | null) => void;
}

/** Gives a number, or null while it is empty. Scrolling over it doesn't change it. */
export default function NumberField({ onChange, ...field }: NumberFieldProps) {
	return <TextField type="number" onWheel={(event) => event.currentTarget.blur()} onChange={(text) => onChange(text === '' ? null : Number(text))} {...field} />;
}
