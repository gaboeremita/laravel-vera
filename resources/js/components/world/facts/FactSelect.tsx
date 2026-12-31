import { GroupedSelect } from '../../common/fields/SelectField.tsx';
import type { FactChoice } from '../../../types/world.ts';

interface FactSelectProps {
	facts: FactChoice[];
	value: number | null;
	onChange: (factId: number | null) => void;
}

export default function FactSelect({ facts, value, onChange }: FactSelectProps) {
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
