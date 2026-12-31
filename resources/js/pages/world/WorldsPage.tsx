import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import CardListPage from '../../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../../components/common/ConfirmationModal.tsx';
import WorldCard from '../../components/world/WorldCard.tsx';
import useWorlds from '../../hooks/world/useWorlds.ts';
import type { LayoutContext } from '../../layouts/AuthenticatedLayout.tsx';
import type { World } from '../../types/world.ts';

export default function WorldsPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const { worlds, isLoading, deleteWorld } = useWorlds(addToast);
	const [deleteTarget, setDeleteTarget] = useState<World | null>(null);

	const confirmDelete = (world: World) => {
		setDeleteTarget(null);
		void deleteWorld(world.id);
	};

	return (
		<>
			<CardListPage title="Worlds" count={worlds.length} isLoading={isLoading} addLabel="+ ADD WORLD" onAdd={() => void navigate('/worlds/create')}>
				{worlds.map((world) => (
					<WorldCard key={world.id} world={world} onEdit={() => void navigate(`/worlds/${world.id}/edit`)} onEnter={() => void navigate(`/worlds/${world.id}/sessions`)} onDelete={() => setDeleteTarget(world)} />
				))}
			</CardListPage>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete world"
					message={`Delete "${deleteTarget.name}"? Its environment asset, sessions, and resident placements will be removed. Assistants and NPCs will not be affected.`}
					onConfirm={() => confirmDelete(deleteTarget)}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
