import { useId } from 'react';
import type { FieldDictation } from '../../hooks/useDictation.ts';
import Field from '../common/fields/Field.tsx';
import FieldBox from '../common/fields/FieldBox.tsx';
import type { TextFieldProps } from '../common/fields/TextField.tsx';
import { FIELD_IN_BOX } from '../../utils/formFieldStyles.ts';
import DictationProgress from './DictationProgress.tsx';
import { DictationButton } from './SpeechButtons.tsx';

interface DictatedTextFieldProps extends Omit<TextFieldProps, 'hint'> {
	dictation: FieldDictation;
}

/** A text field that can also be dictated. `dictation` is what useDictationField returns. */
export default function DictatedTextField({ label, value, onChange, dictation, ...input }: DictatedTextFieldProps) {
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
