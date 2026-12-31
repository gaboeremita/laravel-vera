import { useCallback, useState } from 'react';
import { parsePromptJson, sectionsOrNull } from '../utils/promptTree.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { AddToast } from './useToast.ts';

interface PromptSaving {
	onSave: (sections: PromptSections) => Promise<unknown>;
	addToast: AddToast;
}

/** Changes the prompt with a function from promptTree.ts, given the arguments after its tree. */
export type EditPrompt = <Details extends unknown[]>(change: (tree: PromptSections, ...details: Details) => PromptSections, ...details: Details) => void;

export interface PromptTree {
	sections: PromptSections | null;
	replaceSections: (sections: PromptSections | null) => void;
	edit: EditPrompt;
	isEditingJson: boolean;
	jsonText: string | null;
	jsonError: string | undefined;
	editJson: (text: string) => void;
	openJson: () => void;
	closeJson: () => void;
	save: (() => Promise<unknown>) | null;
	isSaving: boolean;
}

/**
 * A prompt being edited, in a form or as JSON text. Valid JSON updates the
 * sections as it is typed. Without `saving` there is no `save`, and the caller
 * sends the sections with its own form.
 */
export default function usePromptTree(initialSections: PromptSections | null, saving: PromptSaving | null = null): PromptTree {
	const [sections, setSections] = useState(sectionsOrNull(initialSections));
	const [jsonText, setJsonText] = useState<string | null>(null);
	const [isSaving, setIsSaving] = useState(false);
	const isEditingJson = jsonText !== null;

	const replaceSections = useCallback((next: PromptSections | null) => {
		setSections(sectionsOrNull(next));
		setJsonText(null);
	}, []);

	const edit: EditPrompt = (change, ...details) => setSections((tree) => change(tree ?? {}, ...details));

	const editJson = (text: string) => {
		setJsonText(text);
		const parsed = parsePromptJson(text);
		if (parsed.error === undefined) setSections(parsed.sections);
	};

	const save = saving && (() => reportChange(saving.addToast, { success: 'Prompt saved', failure: 'Failed to save prompt', setIsBusy: setIsSaving }, () => saving.onSave(sections ?? {})));

	return {
		sections,
		replaceSections,
		edit,
		isEditingJson,
		jsonText,
		jsonError: jsonText !== null ? parsePromptJson(jsonText).error : undefined,
		editJson,
		openJson: () => setJsonText(JSON.stringify(sections ?? {}, null, 2)),
		closeJson: () => setJsonText(null),
		save,
		isSaving,
	};
}
