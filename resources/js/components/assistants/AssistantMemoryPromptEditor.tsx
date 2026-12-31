import { useState, useEffect } from 'react';
import { route } from 'ziggy-js';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';
import type { PromptSections } from '../../utils/promptTree.ts';
import { failureReason } from '../../utils/reportChange.ts';
import usePromptTree from '../../hooks/usePromptTree.ts';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';

interface MemoryPromptEditorProps {
	assistantId: number | string;
	addToast: AddToast;
}

interface LoadedMemoryPrompt {
	assistantId: number | string | null;
	memoryPrompt: PromptSections | null;
	failed: boolean;
}

function Editor({ memoryPrompt, assistantId, addToast }: MemoryPromptEditorProps & Pick<LoadedMemoryPrompt, 'memoryPrompt'>) {
	const promptTree = usePromptTree(memoryPrompt, {
		onSave: async (sections) => readJson(await api.put(route('memory-prompt.update', { assistant: assistantId }), { memory_prompt: sections })),
		addToast,
	});

	return <PromptTreeEditor promptTree={promptTree} />;
}

export default function AssistantMemoryPromptEditor({ assistantId, addToast }: MemoryPromptEditorProps) {
	const [loaded, setLoaded] = useState<LoadedMemoryPrompt>({ assistantId: null, memoryPrompt: null, failed: false });

	useEffect(() => {
		let cancelled = false;

		const load = async () => {
			try {
				const memoryPrompt = await readJson<PromptSections | null>(await api.get(route('memory-prompt.show', { assistant: assistantId })));
				if (!cancelled) setLoaded({ assistantId, memoryPrompt, failed: false });
			} catch (error) {
				if (cancelled) return;
				setLoaded({ assistantId, memoryPrompt: null, failed: true });
				addToast(failureReason(error, 'Failed to load memory prompt'), 'error');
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
