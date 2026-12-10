import { useState, useEffect } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import AssistantCard from '../components/assistants/AssistantCard.jsx';
import CardListPage from '../components/common/CardListPage.jsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.jsx';
import useAssistants from '../hooks/useAssistants.js';
import { timeAgo } from '../utils/timeAgo.js';

const CLOCK_INTERVAL_MS = 60000;

export default function AssistantsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { assistants, isLoading, deleteAssistant } = useAssistants(addToast);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const interval = setInterval(() => setNow(Date.now()), CLOCK_INTERVAL_MS);
		return () => clearInterval(interval);
	}, []);

	const confirmDelete = () => {
		setDeleteTarget(null);
		void deleteAssistant(deleteTarget.id);
	};

	return (
		<>
			<CardListPage title="Assistants" count={assistants.length} isLoading={isLoading} addLabel="+ ADD ASSISTANT" onAdd={() => navigate('/assistants/create')}>
				{assistants.map((assistant) => (
					<AssistantCard
						key={assistant.id}
						assistant={assistant}
						onEdit={() => navigate(`/assistants/${assistant.id}/edit`)}
						onDelete={() => setDeleteTarget(assistant)}
						action={<button type="button" onClick={() => navigate(`/assistants/${assistant.id}/conversations`)} className="button-primary text-[0.7rem]">SELECT</button>}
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
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
