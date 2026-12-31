import type { ReactNode } from 'react';
import type { EditedModel } from '../../hooks/useProviders.ts';
import Accordion from '../common/Accordion.tsx';
import { SaveButton } from '../common/FormButtons.tsx';
import StatusBadge from '../common/StatusBadge.tsx';

interface ModelFrameProps {
	model: EditedModel;
	isActive: boolean;
	onUpdate: (changes: Partial<EditedModel>) => void;
	onDelete: () => void;
	onDeselect: () => void;
	actions?: ReactNode;
	children: ReactNode;
}

/** The accordion around a model's form, with the badge that deselects the active one. */
export default function ModelFrame({ model, isActive, onUpdate, onDelete, onDeselect, actions = null, children }: ModelFrameProps) {
	return (
		<Accordion
			label="MODEL"
			title={model.name}
			collapsed={model.collapsed}
			badge={isActive ? (
				<button
					type="button"
					onClick={(event) => { event.stopPropagation(); onDeselect(); }}
					className="text-success cursor-pointer hover:text-danger transition-colors"
				>
					<StatusBadge color="text-inherit">active</StatusBadge>
				</button>
			) : null}
			actions={actions}
			onToggle={() => onUpdate({ collapsed: !model.collapsed })}
			onDelete={onDelete}
		>
			{children}
		</Accordion>
	);
}

export function SaveModelButton({ model, onSave }: { model: EditedModel; onSave: () => void }) {
	return (
		<SaveButton onClick={onSave} disabled={model.saving || !model.name.trim()} className="w-full">
			{model.saving ? 'SAVING...' : 'SAVE MODEL'}
		</SaveButton>
	);
}
