import { useSaveDiscordPromptMutation } from '../store/discord.ts';
import type { DiscordPlace } from '../store/discord.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import usePromptTree from './usePromptTree.ts';
import type { PromptTree } from './usePromptTree.ts';

/** The prompt an assistant gets when replying in one place on Discord, as its form edits it. */
export default function useDiscordPrompt(place: DiscordPlace, prompt: PromptSections): PromptTree {
	const [savePrompt, { isLoading: isSaving }] = useSaveDiscordPromptMutation();

	return usePromptTree(prompt, { onSave: (sections) => savePrompt({ ...place, sections }), isSaving });
}
