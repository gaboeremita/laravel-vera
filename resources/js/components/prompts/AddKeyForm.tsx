import { useState } from 'react';
import TextField from '../common/fields/TextField.tsx';
import { FIELD_LABEL } from '../../utils/formFieldStyles.ts';
import type { PromptValueType } from '../../utils/promptTree.ts';

interface AddKeyFormProps {
	buttonLabel: string;
	nameLabel: string;
	onAdd: (name: string, type: PromptValueType) => void;
	className?: string;
	buttonClassName?: string;
}

const TYPES: PromptValueType[] = ['string', 'list', 'object'];

/** A button that opens the form for a new section or key of a prompt. */
export default function AddKeyForm({ buttonLabel, nameLabel, onAdd, className = 'p-3', buttonClassName = 'text-[0.7rem] py-2' }: AddKeyFormProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [name, setName] = useState('');
	const [type, setType] = useState<PromptValueType>('string');
	const trimmedName = name.trim();

	const close = () => {
		setName('');
		setType('string');
		setIsOpen(false);
	};

	const add = () => {
		onAdd(trimmedName, type);
		close();
	};

	if (!isOpen) {
		return (
			<button
				type="button"
				onClick={() => setIsOpen(true)}
				className={`w-full tracking-[0.1em] border border-dashed border-line-1 text-success cursor-pointer hover:border-success/50 hover:bg-bg-1 transition-colors ${buttonClassName}`}
			>
				{buttonLabel}
			</button>
		);
	}

	return (
		<div className={`border border-line-1 space-y-3 ${className}`}>
			<TextField label={nameLabel} value={name} onChange={setName} placeholder="e.g. personality" autoFocus />

			<div>
				<p className={FIELD_LABEL}>Type</p>
				<div className="flex gap-2">
					{TYPES.map((option) => (
						<button
							key={option}
							type="button"
							aria-pressed={type === option}
							onClick={() => setType(option)}
							className={`px-3 py-1 text-[0.7rem] tracking-[0.1em] border transition-colors cursor-pointer ${type === option ? 'border-accent text-accent bg-accent/10' : 'border-line-1 text-fg-3 hover:border-fg-3'}`}
						>
							{option.toUpperCase()}
						</button>
					))}
				</div>
			</div>

			<div className="flex justify-end gap-2">
				<button type="button" onClick={close} className="px-4 py-1.5 text-[0.7rem] tracking-[0.1em] border border-line-1 text-fg-3 cursor-pointer hover:text-fg-1 transition-colors">
					CANCEL
				</button>
				<button
					type="button"
					onClick={add}
					disabled={!trimmedName}
					className={`px-4 py-1.5 text-[0.7rem] tracking-[0.1em] transition-colors ${trimmedName ? 'button-success cursor-pointer' : 'bg-bg-3 text-fg-3 cursor-default'}`}
				>
					ADD
				</button>
			</div>
		</div>
	);
}
