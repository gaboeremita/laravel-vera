import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import ArchiveCard from '../components/archives/ArchiveCard.jsx';
import CardListPage from '../components/common/CardListPage.jsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.jsx';
import useServerData from '../hooks/useServerData.js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';

const loadArchives = async () => readJson(await api.get(route('archives.index')));

function deleteQuestion({ name, assistantNames }) {
	const question = `Delete "${name}"? Its entries and documents are deleted with it.`;

	return assistantNames.length === 0 ? question : `${question} These assistants will be left without an archive: ${assistantNames.join(', ')}.`;
}

export default function ArchivesPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { data: archives, setData: setArchives, isLoading } = useServerData(loadArchives, { initial: [], failure: 'Failed to load archives', addToast });
	const [deleteTarget, setDeleteTarget] = useState(null);

	const confirmDelete = () => reportChange(addToast, { success: 'Archive deleted', failure: 'Failed to delete archive' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('archives.destroy', { archive: deleteTarget.id })));
		setArchives((current) => current.filter(({ id }) => id !== deleteTarget.id));
	});

	return (
		<>
			<CardListPage title="Archives" count={archives.length} isLoading={isLoading} addLabel="+ ADD ARCHIVE" onAdd={() => navigate('/archives/create')}>
				{archives.map((archive) => (
					<ArchiveCard key={archive.id} archive={archive} onEdit={() => navigate(`/archives/${archive.id}`)} onDelete={() => setDeleteTarget(archive)} />
				))}
			</CardListPage>

			{deleteTarget && <DeleteConfirmation title="Delete archive" message={deleteQuestion(deleteTarget)} onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
