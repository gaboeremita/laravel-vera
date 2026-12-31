import { FIELD_INPUT } from '../../../utils/formFieldStyles.ts';
import { passageKey, passageLabel, partnersByPassage } from '../../../utils/world/passages.ts';
import type { PassageEnd, RegionPassages } from '../../../utils/world/passages.ts';

interface PassageSelectProps {
	regions: RegionPassages[];
	value: PassageEnd | null;
	onChange: (passage: PassageEnd | null) => void;
	emptyLabel: string;
	/** The key of a passage that can't be picked. */
	exclude?: string | null;
	disabled?: boolean;
}

export default function PassageSelect({ regions, value, onChange, emptyLabel, exclude = null, disabled = false }: PassageSelectProps) {
	const partners = partnersByPassage(regions);
	const selected = value ? passageKey(value.regionId, value.passageId) : '';

	const select = (key: string) => {
		if (key === '') return onChange(null);
		const separator = key.indexOf(':');
		onChange({ regionId: Number(key.slice(0, separator)), passageId: key.slice(separator + 1) });
	};

	return (
		<select value={selected} onChange={(event) => select(event.target.value)} className={FIELD_INPUT} disabled={disabled}>
			<option value="">{emptyLabel}</option>
			{regions.filter((region) => region.passages.length > 0).map((region) => (
				<optgroup key={region.id} label={region.name.toUpperCase()}>
					{region.passages.map((passage) => {
						const key = passageKey(region.id, passage.id);
						const partner = partners.get(key);
						const partnerNote = partner && key !== selected ? ` (↔ ${passageLabel(regions, partner.regionId, partner.passageId)})` : '';
						return <option key={key} value={key} disabled={key === exclude}>{`${region.name} – ${passage.name}${partnerNote}`}</option>;
					})}
				</optgroup>
			))}
		</select>
	);
}
