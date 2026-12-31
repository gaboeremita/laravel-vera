import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import AssistantCard from '../../components/assistants/AssistantCard.tsx';
import CardListPage from '../../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.tsx';
import useServerData from '../../hooks/useServerData.ts';
import { api, ensureOk, readJson } from '../../utils/api.ts';
import { reportChange } from '../../utils/reportChange.ts';
import type { AssistantSummary } from '../../hooks/useAssistants.ts';
import type { LayoutContext } from '../../layouts/AuthenticatedLayout.tsx';

const loadNpcs = async () => readJson<AssistantSummary[]>(await api.get(route('npcs.index')));

export default function NpcsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const { data: npcs, setData: setNpcs, isLoading } = useServerData(loadNpcs, { initial: [], failure: 'Failed to load NPCs', addToast });
	const [deleteTarget, setDeleteTarget] = useState<AssistantSummary | null>(null);

	const confirmDelete = (npc: AssistantSummary) => reportChange(addToast, { success: 'NPC deleted', failure: 'Failed to delete NPC' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('npcs.destroy', { npc: npc.id })));
		setNpcs((current) => current.filter(({ id }) => id !== npc.id));
	});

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
					onConfirm={() => void confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
