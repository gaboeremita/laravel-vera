import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AssistantCard from '../../components/assistants/AssistantCard.tsx';
import CardListPage from '../../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.tsx';
import { useDeleteNpcMutation, useNpcsQuery } from '../../store/assistants.ts';
import type { AssistantSummary } from '../../store/assistants.ts';

export default function NpcsPage() {
	const navigate = useNavigate();
	const { data: npcs = [], isLoading } = useNpcsQuery();
	const [deleteNpc] = useDeleteNpcMutation();
	const [deleteTarget, setDeleteTarget] = useState<AssistantSummary | null>(null);

	const confirmDelete = (npc: AssistantSummary) => {
		setDeleteTarget(null);
		void deleteNpc(npc.id);
	};

	return (
		<>
			<CardListPage title="NPCs" count={npcs.length} isLoading={isLoading} addLabel="+ ADD NPC" onAdd={() => void navigate('/npcs/create')}>
				{npcs.map((npc) => (
					<AssistantCard key={npc.id} assistant={npc} onEdit={() => void navigate(`/npcs/${npc.id}/edit`)} onDelete={() => setDeleteTarget(npc)} />
				))}
			</CardListPage>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete NPC"
					message={`Delete "${deleteTarget.name}"? Its resident placements will be removed. Worlds and other assistants will not be affected.`}
					onConfirm={() => confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
