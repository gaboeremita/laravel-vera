import { GroupedSelect } from '../../common/fields/SelectField.jsx';

export default function FactSelect({ facts, value, onChange }) {
	return (
		<GroupedSelect
			ariaLabel="Reveals fact"
			emptyLabel="— no fact —"
			options={facts}
			groupBy={(fact) => fact.holderName}
			optionLabel={(fact) => fact.topic}
			value={value}
			onChange={onChange}
		/>
	);
}
