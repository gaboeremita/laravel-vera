import { useState } from 'react';
import type { ReactNode } from 'react';
import { FIELD_INPUT } from '../../utils/formFieldStyles.ts';

type Mode = 'form' | 'json';

interface FormOrJsonProps<Value> {
	value: unknown;
	accepts: (parsed: unknown) => parsed is Value;
	error: string;
	rows: number;
	onChange: (value: Value) => void;
	children: ReactNode;
}

const MODES: { id: Mode; label: string }[] = [{ id: 'form', label: 'Form' }, { id: 'json', label: 'JSON' }];

/**
 * A value edited through the form in `children`, or typed as JSON. Typed JSON
 * that `accepts` takes is passed to onChange; any other shows `error`.
 */
export default function FormOrJson<Value>({ value, accepts, error, rows, onChange, children }: FormOrJsonProps<Value>) {
	const [mode, setMode] = useState<Mode>('form');
	const [text, setText] = useState('');
	const [isInvalid, setIsInvalid] = useState(false);

	const switchTo = (next: Mode) => {
		if (next === 'json') {
			setText(JSON.stringify(value, null, 2));
			setIsInvalid(false);
		}
		setMode(next);
	};

	const changeText = (typed: string) => {
		setText(typed);
		let parsed: unknown;
		try {
			parsed = JSON.parse(typed);
		} catch {
			return setIsInvalid(true);
		}
		if (!accepts(parsed)) return setIsInvalid(true);
		setIsInvalid(false);
		onChange(parsed);
	};

	return (
		<div className="space-y-3">
			<div className="flex justify-end gap-1">
				{MODES.map(({ id, label }) => (
					<button
						key={id}
						type="button"
						onClick={() => switchTo(id)}
						className={`text-[0.65rem] tracking-[0.1em] uppercase px-3 py-1 border transition-colors cursor-pointer ${
							mode === id ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'
						}`}
					>
						{label}
					</button>
				))}
			</div>

			{mode === 'form' ? children : (
				<div>
					<textarea value={text} onChange={(event) => changeText(event.target.value)} rows={rows} aria-label="JSON" className={`${FIELD_INPUT} resize-none font-mono text-xs`} />
					{isInvalid && <p className="text-danger text-[0.65rem] tracking-[0.05em] mt-1">{error}</p>}
				</div>
			)}
		</div>
	);
}
