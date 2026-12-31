import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ArchiveCard from '../components/archives/ArchiveCard.tsx';
import CardListPage from '../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import { useArchivesQuery, useDeleteArchiveMutation } from '../store/archives.ts';
import type { ArchiveSummary } from '../types/archives.ts';

function deleteQuestion({ name, assistantNames }: ArchiveSummary) {
	const question = `Delete "${name}"? Its entries and documents are deleted with it.`;

	return assistantNames.length === 0 ? question : `${question} These assistants will be left without an archive: ${assistantNames.join(', ')}.`;
}

export default function ArchivesPage() {
	const navigate = useNavigate();
	const { data: archives = [], isLoading } = useArchivesQuery();
	const [deleteArchive] = useDeleteArchiveMutation();
	const [deleteTarget, setDeleteTarget] = useState<ArchiveSummary | null>(null);

	const confirmDelete = (archive: ArchiveSummary) => {
		setDeleteTarget(null);
		void deleteArchive(archive.id);
	};

	return (
		<>
			<CardListPage title="Archives" count={archives.length} isLoading={isLoading} addLabel="+ ADD ARCHIVE" onAdd={() => void navigate('/archives/create')}>
				{archives.map((archive) => (
					<ArchiveCard key={archive.id} archive={archive} onEdit={() => void navigate(`/archives/${archive.id}`)} onDelete={() => setDeleteTarget(archive)} />
				))}
			</CardListPage>

			{deleteTarget && <DeleteConfirmation title="Delete archive" message={deleteQuestion(deleteTarget)} onConfirm={() => confirmDelete(deleteTarget)} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
