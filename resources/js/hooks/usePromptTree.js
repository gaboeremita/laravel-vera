import { useCallback, useState } from 'react';
import { parsePromptJson, sectionsOrNull } from '../utils/promptTree.js';
import { reportChange } from '../utils/reportChange.js';

/**
 * A prompt being edited, in a form or as JSON text. Valid JSON updates the
 * sections as it is typed. `edit` takes a function from `promptTree.js` and the
 * arguments after its tree. Without `onSave` there is no `save`, and the caller
 * sends the sections with its own form.
 */
export default function usePromptTree(initialSections, { onSave = null, addToast } = {}) {
	const [sections, setSections] = useState(sectionsOrNull(initialSections));
	const [jsonText, setJsonText] = useState(null);
	const [isSaving, setIsSaving] = useState(false);
	const isEditingJson = jsonText !== null;

	const replaceSections = useCallback((next) => {
		setSections(sectionsOrNull(next));
		setJsonText(null);
	}, []);

	const edit = (change, ...details) => setSections((tree) => change(tree, ...details));

	const editJson = (text) => {
		setJsonText(text);
		const parsed = parsePromptJson(text);
		if (!parsed.error) setSections(parsed.sections);
	};

	const save = () => reportChange(addToast, { success: 'Prompt saved', failure: 'Failed to save prompt', setIsBusy: setIsSaving }, () => onSave(sections ?? {}));

	return {
		sections,
		replaceSections,
		edit,
		isEditingJson,
		jsonText,
		jsonError: isEditingJson ? parsePromptJson(jsonText).error : undefined,
		editJson,
		openJson: () => setJsonText(JSON.stringify(sections ?? {}, null, 2)),
		closeJson: () => setJsonText(null),
		save: onSave ? save : null,
		isSaving,
	};
}
