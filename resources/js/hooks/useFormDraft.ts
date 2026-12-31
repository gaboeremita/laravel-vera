import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

interface FormDraft<Fields> {
	draft: Fields;
	setDraft: Dispatch<SetStateAction<Fields>>;
	/** Whether the draft differs from what is saved. */
	isDirty: boolean;
}

/**
 * The fields of something saved, as a form edits them. The draft starts over
 * when what is saved changes. Reading the same values again keeps it.
 */
export default function useFormDraft<Fields>(saved: Fields): FormDraft<Fields> {
	const written = JSON.stringify(saved);
	const [previousWritten, setPreviousWritten] = useState(written);
	const [draft, setDraft] = useState(() => saved);

	if (previousWritten !== written) {
		setPreviousWritten(written);
		setDraft(() => saved);
	}

	return { draft, setDraft, isDirty: JSON.stringify(draft) !== written };
}
