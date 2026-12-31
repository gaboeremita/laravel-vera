import usePromptTree from '../../hooks/usePromptTree.ts';
import { useSaveVoicePromptMutation } from '../../store/providers.ts';
import type { VoicePromptOwner } from '../../store/providers.ts';
import type { PromptSections } from '../../utils/promptTree.ts';
import PromptTreeEditor from '../prompts/PromptTreeEditor.tsx';

interface VoicePromptEditorProps {
	label: string;
	hint: string;
	prompt: PromptSections | null | undefined;
	owner: VoicePromptOwner;
}

/** The prompt of a voice provider or a voice model, saved apart from its other fields. */
export default function VoicePromptEditor({ label, hint, prompt, owner }: VoicePromptEditorProps) {
	const [savePrompt, { isLoading: isSaving }] = useSaveVoicePromptMutation();
	const promptTree = usePromptTree(prompt ?? null, { onSave: (sections) => savePrompt({ ...owner, sections }), isSaving });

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
