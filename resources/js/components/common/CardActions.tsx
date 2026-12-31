import type { ReactNode } from 'react';

interface CardActionsProps {
	onEdit: () => void;
	onDelete: () => void;
	children?: ReactNode;
}

/** The bottom of a card: its Edit and Delete buttons and, at the right, what the card is for. */
export default function CardActions({ onEdit, onDelete, children }: CardActionsProps) {
	return (
		<div className="border-t border-line-1 px-4 py-3 flex items-center justify-between gap-3 mt-auto">
			<div className="flex items-center gap-3">
				<button type="button" onClick={onEdit} className="text-fg-3 text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-fg-1 transition-colors">EDIT</button>
				<button type="button" onClick={onDelete} className="text-danger/70 text-[0.7rem] tracking-[0.1em] cursor-pointer hover:text-danger transition-colors">DELETE</button>
			</div>
			{children}
		</div>
	);
}
