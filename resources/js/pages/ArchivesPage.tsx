import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import ArchiveCard from '../components/archives/ArchiveCard.tsx';
import CardListPage from '../components/common/CardListPage.tsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.tsx';
import useServerData from '../hooks/useServerData.ts';
import { api, ensureOk, readJson } from '../utils/api.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';
import type { ArchiveSummary } from '../types/archives.ts';

const loadArchives = async () => readJson<ArchiveSummary[]>(await api.get(route('archives.index')));

function deleteQuestion({ name, assistantNames }: ArchiveSummary) {
	const question = `Delete "${name}"? Its entries and documents are deleted with it.`;

	return assistantNames.length === 0 ? question : `${question} These assistants will be left without an archive: ${assistantNames.join(', ')}.`;
}

export default function ArchivesPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const { data: archives, setData: setArchives, isLoading } = useServerData(loadArchives, { initial: [], failure: 'Failed to load archives', addToast });
	const [deleteTarget, setDeleteTarget] = useState<ArchiveSummary | null>(null);

	const confirmDelete = (archive: ArchiveSummary) => reportChange(addToast, { success: 'Archive deleted', failure: 'Failed to delete archive' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('archives.destroy', { archive: archive.id })));
		setArchives((current) => current.filter(({ id }) => id !== archive.id));
	});

	return (
		<>
			<CardListPage title="Archives" count={archives.length} isLoading={isLoading} addLabel="+ ADD ARCHIVE" onAdd={() => void navigate('/archives/create')}>
				{archives.map((archive) => (
					<ArchiveCard key={archive.id} archive={archive} onEdit={() => void navigate(`/archives/${archive.id}`)} onDelete={() => setDeleteTarget(archive)} />
				))}
			</CardListPage>

			{deleteTarget && <DeleteConfirmation title="Delete archive" message={deleteQuestion(deleteTarget)} onConfirm={() => void confirmDelete(deleteTarget)} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
