import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import { failureReason, reportChange } from '../utils/reportChange.ts';
import usePromptTree from './usePromptTree.ts';
import type { PromptTree } from './usePromptTree.ts';
import type { AddToast } from './useToast.ts';

interface AssistantPrompt {
	promptTree: PromptTree;
	isLoading: boolean;
	failedToLoad: boolean;
	destroy: () => Promise<void | null>;
}

interface LoadedPrompt {
	assistantId: number | string | null;
	failed: boolean;
}

/** The assistant's own prompt, loaded from and saved to the server. */
export default function usePrompt(assistantId: number | string, addToast: AddToast): AssistantPrompt {
	const promptTree = usePromptTree(null, {
		onSave: async (sections) => readJson<PromptSections | null>(await api.put(route('prompt.update', { assistant: assistantId }), { prompt: sections })),
		addToast,
	});
	const { replaceSections } = promptTree;
	const [loaded, setLoaded] = useState<LoadedPrompt>({ assistantId: null, failed: false });
	const isLoading = loaded.assistantId !== assistantId;

	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			try {
				const sections = await readJson<PromptSections | null>(await api.get(route('prompt.show', { assistant: assistantId })));
				if (cancelled) return;
				replaceSections(sections);
				setLoaded({ assistantId, failed: false });
			} catch (error) {
				if (cancelled) return;
				setLoaded({ assistantId, failed: true });
				addToast(failureReason(error, 'Failed to load prompt'), 'error');
			}
		};
		void load();

		return () => { cancelled = true; };
	}, [assistantId, replaceSections, addToast]);

	const destroy = () => reportChange(addToast, { success: 'Prompt deleted', failure: 'Failed to delete prompt' }, async () => {
		await ensureOk(await api.delete(route('prompt.destroy', { assistant: assistantId })));
		replaceSections(null);
	});

	return { promptTree, isLoading, failedToLoad: !isLoading && loaded.failed, destroy };
}
