import CheckboxField from '../common/fields/CheckboxField.jsx';

/** Ticks or unticks every one of the tools; a dash shows when only some are ticked. */
export default function ToolGroupCheckbox({ label, tools, isPicked, onPick }) {
	const picked = tools.filter(isPicked).length;

	return (
		<CheckboxField
			label={label}
			checked={picked === tools.length}
			isPartial={picked > 0 && picked < tools.length}
			onChange={(checked) => onPick(tools, checked)}
		/>
	);
}
