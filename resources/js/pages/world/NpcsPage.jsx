import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import AssistantCard from '../../components/assistants/AssistantCard.jsx';
import CardListPage from '../../components/common/CardListPage.jsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.jsx';
import useServerData from '../../hooks/useServerData.js';
import { api, ensureOk, readJson } from '../../utils/api.js';
import { reportChange } from '../../utils/reportChange.js';

const loadNpcs = async () => readJson(await api.get(route('npcs.index')));

export default function NpcsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { data: npcs, setData: setNpcs, isLoading } = useServerData(loadNpcs, { initial: [], failure: 'Failed to load NPCs', addToast });
	const [deleteTarget, setDeleteTarget] = useState(null);

	const confirmDelete = () => reportChange(addToast, { success: 'NPC deleted', failure: 'Failed to delete NPC' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('npcs.destroy', { npc: deleteTarget.id })));
		setNpcs((current) => current.filter(({ id }) => id !== deleteTarget.id));
	});

	return (
		<>
			<CardListPage title="NPCs" count={npcs.length} isLoading={isLoading} addLabel="+ ADD NPC" onAdd={() => navigate('/npcs/create')}>
				{npcs.map((npc) => (
					<AssistantCard key={npc.id} assistant={npc} onEdit={() => navigate(`/npcs/${npc.id}/edit`)} onDelete={() => setDeleteTarget(npc)} />
				))}
			</CardListPage>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete NPC"
					message={`Delete "${deleteTarget.name}"? Its resident placements will be removed. Worlds and other assistants will not be affected.`}
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
