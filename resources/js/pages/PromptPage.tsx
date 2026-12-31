import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import Header from '../components/Header.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import PromptTreeEditor from '../components/prompts/PromptTreeEditor.tsx';
import useAssistantPrompt from '../hooks/useAssistantPrompt.ts';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import { useDeletePromptMutation, usePromptQuery } from '../store/prompts.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { PageStatus } from '../utils/pageStatus.ts';
import type { PromptSections } from '../utils/promptTree.ts';

interface PromptHeaderProps {
	assistantId: number;
	status: PageStatus;
	counter?: string | null;
}

function PromptHeader({ assistantId, status, counter }: PromptHeaderProps) {
	const navigate = useNavigate();

	return (
		<Header
			settingsPath={`/assistants/${assistantId}/settings`}
			menuItems={getAssistantMenuItems(assistantId)}
			status={status}
			counter={counter}
			onBack={() => void navigate(-1)}
		>
			<span className="text-fg-2 text-sm tracking-[0.05em]">Prompt</span>
		</Header>
	);
}

function PromptForm({ assistantId, saved }: { assistantId: number; saved: PromptSections | null }) {
	const promptTree = useAssistantPrompt(assistantId, saved);
	const [deletePrompt] = useDeletePromptMutation();
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const { sections } = promptTree;

	const confirmDelete = async () => {
		setConfirmingDelete(false);
		const { error } = await deletePrompt(assistantId);
		if (!error) promptTree.replaceSections(null);
	};

	return (
		<>
			<PromptHeader assistantId={assistantId} status={pageStatus({ isSaving: promptTree.isSaving })} counter={sections ? `SECTIONS: ${Object.keys(sections).length}` : null} />

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				<PromptTreeEditor
					promptTree={promptTree}
					jsonRows={20}
					heading={sections && (
						<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer">
							DELETE PROMPT
						</button>
					)}
				/>
			</div>

			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete prompt"
					message="Delete the entire prompt? This cannot be undone."
					onConfirm={() => void confirmDelete()}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</>
	);
}

export default function PromptPage() {
	const { assistantId } = useOutletContext<AssistantContext>();
	const prompt = usePromptQuery(assistantId);
	const { isLoading, hasFailed } = useFreshAnswer(prompt);

	if (!isLoading && !hasFailed) return <PromptForm assistantId={assistantId} saved={prompt.data ?? null} />;

	return (
		<>
			<PromptHeader assistantId={assistantId} status={pageStatus({ isLoading })} />
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				{isLoading
					? <span className="text-fg-3 text-sm cursor-effect">Loading...</span>
					: <p className="text-danger text-sm">The prompt couldn't be loaded. Reload the page to try again.</p>}
			</div>
		</>
	);
}
