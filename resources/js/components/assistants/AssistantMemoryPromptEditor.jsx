import { useState, useEffect } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import usePromptTree from '../../hooks/usePromptTree.js';
import PromptTreeEditor from '../prompts/PromptTreeEditor.jsx';

function Editor({ memoryPrompt, assistantId, addToast }) {
	const promptTree = usePromptTree(memoryPrompt, {
		onSave: async (sections) => readJson(await api.put(route('memory-prompt.update', { assistant: assistantId }), { memory_prompt: sections })),
		addToast,
	});

	return <PromptTreeEditor promptTree={promptTree} />;
}

export default function AssistantMemoryPromptEditor({ assistantId, addToast }) {
	const [loaded, setLoaded] = useState({ assistantId: null, memoryPrompt: null, failed: false });

	useEffect(() => {
		let cancelled = false;

		const load = async () => {
			try {
				const memoryPrompt = await readJson(await api.get(route('memory-prompt.show', { assistant: assistantId })));
				if (!cancelled) setLoaded({ assistantId, memoryPrompt, failed: false });
			} catch (error) {
				if (cancelled) return;
				setLoaded({ assistantId, memoryPrompt: null, failed: true });
				addToast(error.message || 'Failed to load memory prompt', 'error');
			}
		};
		void load();

		return () => {
			cancelled = true;
		};
	}, [assistantId, addToast]);

	if (loaded.assistantId !== assistantId) {
		return <span className="text-fg-3 text-sm cursor-effect">Loading...</span>;
	}
	if (loaded.failed) {
		return <p className="text-danger text-sm">The memory prompt couldn't be loaded. Reload the page to try again.</p>;
	}

	return <Editor key={assistantId} memoryPrompt={loaded.memoryPrompt} assistantId={assistantId} addToast={addToast} />;
}
