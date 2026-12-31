import type { ReactNode } from 'react';

interface SaveButtonProps {
	onClick: () => void;
	disabled: boolean;
	className?: string;
	children: ReactNode;
}

interface FormActionsProps {
	saveLabel: string;
	canSave: boolean;
	onSave: () => void;
	onCancel?: (() => void) | null;
}

export function SaveButton({ onClick, disabled, className = '', children }: SaveButtonProps) {
	return (
		<button
			type="button"
			onClick={onClick}
			disabled={disabled}
			className={`text-[0.75rem] tracking-[0.1em] py-2 transition-colors ${disabled ? 'bg-bg-3 text-fg-3 cursor-default' : 'button-success cursor-pointer'} ${className}`}
		>
			{children}
		</button>
	);
}

/** The buttons that end a form inside an editor. A form that can't be cancelled only saves. */
export function FormActions({ saveLabel, canSave, onSave, onCancel = null }: FormActionsProps) {
	return (
		<div className="flex justify-end gap-3">
			{onCancel && <button type="button" onClick={onCancel} className="text-fg-3 text-[0.7rem] tracking-[0.1em] px-4 py-1.5 cursor-pointer hover:text-fg-1 transition-colors">CANCEL</button>}
			<button type="button" onClick={onSave} disabled={!canSave} className={`text-[0.7rem] tracking-[0.1em] px-4 py-1.5 transition-colors ${canSave ? 'button-success cursor-pointer' : 'bg-bg-3 text-fg-3 cursor-default'}`}>
				{saveLabel}
			</button>
		</div>
	);
}
