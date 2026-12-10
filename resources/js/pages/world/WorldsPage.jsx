import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import CardListPage from '../../components/common/CardListPage.jsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.jsx';
import WorldCard from '../../components/world/WorldCard.jsx';
import useWorlds from '../../hooks/world/useWorlds.js';

export default function WorldsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { worlds, isLoading, deleteWorld } = useWorlds(addToast);
	const [deleteTarget, setDeleteTarget] = useState(null);

	const confirmDelete = () => {
		setDeleteTarget(null);
		void deleteWorld(deleteTarget.id);
	};

	return (
		<>
			<CardListPage title="Worlds" count={worlds.length} isLoading={isLoading} addLabel="+ ADD WORLD" onAdd={() => navigate('/worlds/create')}>
				{worlds.map((world) => (
					<WorldCard key={world.id} world={world} onEdit={() => navigate(`/worlds/${world.id}/edit`)} onEnter={() => navigate(`/worlds/${world.id}/sessions`)} onDelete={() => setDeleteTarget(world)} />
				))}
			</CardListPage>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete world"
					message={`Delete "${deleteTarget.name}"? Its environment asset, sessions, and resident placements will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
