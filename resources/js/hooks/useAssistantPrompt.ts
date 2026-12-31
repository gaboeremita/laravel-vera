import { useSavePromptMutation } from '../store/prompts.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import usePromptTree from './usePromptTree.ts';
import type { PromptTree } from './usePromptTree.ts';

/** The assistant's own prompt, as its form edits it. */
export default function useAssistantPrompt(assistantId: number, prompt: PromptSections | null): PromptTree {
	const [savePrompt, { isLoading: isSaving }] = useSavePromptMutation();

	return usePromptTree(prompt, { onSave: (sections) => savePrompt({ assistantId, sections }), isSaving });
}
