import { useId } from 'react';
import Field from '../common/fields/Field.jsx';
import FieldBox from '../common/fields/FieldBox.jsx';
import { FIELD_IN_BOX } from '../../utils/formFieldStyles.js';
import DictationProgress from './DictationProgress.jsx';
import { DictationButton } from './SpeechButtons.jsx';

/** A text field that can also be dictated. `dictation` is what useDictationField returns. */
export default function DictatedTextField({ label, value, onChange, dictation, ...input }) {
	const id = useId();

	return (
		<Field id={id} label={label}>
			<FieldBox after={<DictationButton dictation={dictation} />}>
				{dictation.isActive
					? <DictationProgress dictation={dictation} />
					: <input id={id} type="text" value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={FIELD_IN_BOX} {...input} />}
			</FieldBox>
		</Field>
	);
}
