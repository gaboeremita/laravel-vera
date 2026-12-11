import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import usePromptTree from './usePromptTree.js';

/** The assistant's own prompt, loaded from and saved to the server. */
export default function usePrompt(assistantId, addToast) {
	const promptTree = usePromptTree(null, {
		onSave: async (sections) => readJson(await api.put(route('prompt.update', { assistant: assistantId }), { prompt: sections })),
		addToast,
	});
	const { replaceSections } = promptTree;
	const [loaded, setLoaded] = useState({ assistantId: null, failed: false });
	const isLoading = loaded.assistantId !== assistantId;

	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			try {
				const sections = await readJson(await api.get(route('prompt.show', { assistant: assistantId })));
				if (cancelled) return;
				replaceSections(sections);
				setLoaded({ assistantId, failed: false });
			} catch (error) {
				if (cancelled) return;
				setLoaded({ assistantId, failed: true });
				addToast(error.message || 'Failed to load prompt', 'error');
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
