import { useId } from 'react';
import { FIELD_INPUT } from '../../../utils/formFieldStyles.ts';
import Field from './Field.tsx';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const UNSET_SWATCH = '#ffffff';

interface ColorFieldProps {
	label: string;
	value: string;
	onChange: (color: string) => void;
}

/** An optional color as a hex code, typed or picked. An empty string means none. */
export default function ColorField({ label, value, onChange }: ColorFieldProps) {
	const id = useId();

	return (
		<Field id={id} label={label}>
			<div className="flex gap-2">
				<input
					type="color"
					aria-label={`Pick the ${label.toLowerCase()}`}
					value={HEX_COLOR.test(value) ? value : UNSET_SWATCH}
					onChange={(event) => onChange(event.target.value)}
					className="h-auto w-10 shrink-0 cursor-pointer border border-line-1 bg-bg-1 p-1"
				/>
				<input id={id} type="text" value={value} onChange={(event) => onChange(event.target.value)} placeholder="#RRGGBB" className={FIELD_INPUT} />
			</div>
		</Field>
	);
}
