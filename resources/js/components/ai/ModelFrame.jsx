import Accordion from '../common/Accordion.jsx';
import { SaveButton } from '../common/FormFields.jsx';

/** The accordion around a model's form, with the badge that deselects the active one. */
export default function ModelFrame({ model, isActive, onUpdate, onDelete, onDeselect, actions = null, children }) {
	return (
		<Accordion
			label="MODEL"
			title={model.name}
			collapsed={model.collapsed}
			badge={isActive ? (
				<button
					type="button"
					onClick={(event) => { event.stopPropagation(); onDeselect(); }}
					className="text-success text-[0.6rem] tracking-[0.15em] cursor-pointer hover:text-danger transition-colors"
				>
					● ACTIVE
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

export function SaveModelButton({ model, onSave }) {
	return (
		<SaveButton onClick={onSave} disabled={model.saving || !model.name.trim()} className="w-full">
			{model.saving ? 'SAVING...' : 'SAVE MODEL'}
		</SaveButton>
	);
}
