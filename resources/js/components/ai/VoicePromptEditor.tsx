import usePromptTree from '../../hooks/usePromptTree.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';
import type { PromptSections } from '../../utils/promptTree.ts';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';

interface VoicePromptEditorProps {
	label: string;
	hint: string;
	prompt: PromptSections | null | undefined;
	url: string;
	addToast: AddToast;
}

/** The prompt of a voice provider or a voice model, saved to its own address. */
export default function VoicePromptEditor({ label, hint, prompt, url, addToast }: VoicePromptEditorProps) {
	const promptTree = usePromptTree(prompt ?? null, {
		onSave: async (sections) => readJson(await api.patch(url, { prompt: sections })),
		addToast,
	});

	return (
		<div>
			<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">
				{label}
				<span className="text-fg-3 ml-2 normal-case">{hint}</span>
			</span>
			<div className="mt-2">
				<PromptTreeEditor promptTree={promptTree} />
			</div>
		</div>
	);
}
