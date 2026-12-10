import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import Header from '../components/Header.jsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.jsx';
import PromptTreeEditor from '../components/prompts/PromptTreeEditor.jsx';
import usePrompt from '../hooks/usePrompt.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { pageStatus } from '../utils/pageStatus.js';

export default function PromptPage() {
	const navigate = useNavigate();
	const { assistantId, addToast } = useOutletContext();
	const { promptTree, isLoading, failedToLoad, destroy } = usePrompt(assistantId, addToast);
	const [confirmingDelete, setConfirmingDelete] = useState(false);
	const { sections } = promptTree;

	return (
		<>
			<Header
				settingsPath={`/assistants/${assistantId}/settings`}
				menuItems={getAssistantMenuItems(assistantId)}
				status={pageStatus({ isLoading, isSaving: promptTree.isSaving })}
				counter={!isLoading && sections ? `SECTIONS: ${Object.keys(sections).length}` : null}
				onBack={() => navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Prompt</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
				{isLoading && <span className="text-fg-3 text-sm cursor-effect">Loading...</span>}
				{failedToLoad && <p className="text-danger text-sm">The prompt couldn't be loaded. Reload the page to try again.</p>}
				{!isLoading && !failedToLoad && (
					<PromptTreeEditor
						promptTree={promptTree}
						jsonRows={20}
						heading={sections && (
							<button type="button" onClick={() => setConfirmingDelete(true)} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer">
								DELETE PROMPT
							</button>
						)}
					/>
				)}
			</div>

			{confirmingDelete && (
				<DeleteConfirmation
					title="Delete prompt"
					message="Delete the entire prompt? This cannot be undone."
					onConfirm={() => {
						setConfirmingDelete(false);
						destroy();
					}}
					onCancel={() => setConfirmingDelete(false)}
				/>
			)}
		</>
	);
}
