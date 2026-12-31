import useFreshAnswer from '../../hooks/useFreshAnswer.ts';
import usePromptTree from '../../hooks/usePromptTree.ts';
import { useMemoryPromptQuery, useSaveMemoryPromptMutation } from '../../store/prompts.ts';
import type { PromptSections } from '../../utils/promptTree.ts';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';

function Editor({ assistantId, saved }: { assistantId: number; saved: PromptSections | null }) {
	const [savePrompt, { isLoading: isSaving }] = useSaveMemoryPromptMutation();
	const promptTree = usePromptTree(saved, { onSave: (sections) => savePrompt({ assistantId, sections }), isSaving });

	return <PromptTreeEditor promptTree={promptTree} />;
}

export default function AssistantMemoryPromptEditor({ assistantId }: { assistantId: number }) {
	const memoryPrompt = useMemoryPromptQuery(assistantId);
	const { isLoading, hasFailed } = useFreshAnswer(memoryPrompt);

	if (isLoading) return <span className="text-fg-3 text-sm cursor-effect">Loading...</span>;
	if (hasFailed) return <p className="text-danger text-sm">The memory prompt couldn't be loaded. Reload the page to try again.</p>;

	return <Editor assistantId={assistantId} saved={memoryPrompt.data ?? null} />;
}
