import { useState } from 'react';
import type { KeyboardEvent } from 'react';

interface TitleFieldProps {
	title: string;
	label: string;
	onFinish: (renamed: string | null) => void;
	className: string;
}

/**
 * Renames something in place. Enter or leaving the field saves it and Escape
 * doesn't; `onFinish` gets the new title, or null when it stays as it was.
 */
export default function TitleField({ title, label, onFinish, className }: TitleFieldProps) {
	const [draft, setDraft] = useState(title);

	const save = () => {
		const renamed = draft.trim();
		onFinish(renamed && renamed !== title ? renamed : null);
	};
	const handleKeyDown = (event: KeyboardEvent) => {
		event.stopPropagation();
		if (event.key !== 'Enter' && event.key !== 'Escape') return;
		event.preventDefault();
		if (event.key === 'Enter') save();
		else onFinish(null);
	};

	return (
		<input
			autoFocus
			type="text"
			value={draft}
			onFocus={(event) => event.target.select()}
			onChange={(event) => setDraft(event.target.value)}
			onKeyDown={handleKeyDown}
			onBlur={save}
			maxLength={100}
			aria-label={label}
			className={`bg-transparent border-b border-accent outline-none caret-accent ${className}`}
		/>
	);
}
