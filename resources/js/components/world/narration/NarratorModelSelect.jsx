import ToolModelSelect from '../../ai/ToolModelSelect.jsx';

/** Picks which of the user's models narrates objects and items in this world. */
export default function NarratorModelSelect({ value, onChange }) {
	return (
		<ToolModelSelect
			label="Narrator model"
			hint="(judges and narrates objects and items; needs tool calling)"
			emptyLabel="— the app's default model —"
			value={value}
			onChange={onChange}
		/>
	);
}
