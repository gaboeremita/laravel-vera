import { useState, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import AssistantCard from '../components/assistants/AssistantCard.tsx';
import CardListPage from '../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import useAssistants from '../hooks/useAssistants.ts';
import { timeAgo } from '../utils/timeAgo.ts';
import type { AssistantSummary } from '../hooks/useAssistants.ts';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';

const CLOCK_INTERVAL_MS = 60000;

export default function AssistantsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const { assistants, isLoading, deleteAssistant } = useAssistants(addToast);
	const [deleteTarget, setDeleteTarget] = useState<AssistantSummary | null>(null);
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const interval = setInterval(() => setNow(Date.now()), CLOCK_INTERVAL_MS);
		return () => clearInterval(interval);
	}, []);

	const confirmDelete = (assistant: AssistantSummary) => {
		setDeleteTarget(null);
		void deleteAssistant(assistant.id);
	};

	return (
		<>
			<CardListPage title="Assistants" count={assistants.length} isLoading={isLoading} addLabel="+ ADD ASSISTANT" onAdd={() => void navigate('/assistants/create')}>
				{assistants.map((assistant) => (
					<AssistantCard
						key={assistant.id}
						assistant={assistant}
						onEdit={() => void navigate(`/assistants/${assistant.id}/edit`)}
						onDelete={() => setDeleteTarget(assistant)}
						action={<button type="button" onClick={() => void navigate(`/assistants/${assistant.id}/conversations`)} className="button-primary text-[0.7rem]">SELECT</button>}
					>
						<div className="px-4 pb-3 flex gap-4 text-fg-3 text-[0.65rem] tracking-[0.05em]">
							<span>⏱ {assistant.last_activity ? timeAgo(assistant.last_activity, now) : 'No activity'}</span>
							<span>💬 {assistant.conversations_count} conversations</span>
						</div>
					</AssistantCard>
				))}
			</CardListPage>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete assistant"
					message={`Delete "${deleteTarget.name}"? All conversations and data will be lost.`}
					onConfirm={() => confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
