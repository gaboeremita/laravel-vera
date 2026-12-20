import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import ArchiveEditor from '../components/archives/ArchiveEditor.jsx';
import Header from '../components/Header.jsx';

export default function CreateArchivePage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const [archive, setArchive] = useState({ name: '', description: '', retrievalLimit: 5, entries: [], removedEntryIds: [], files: [], draftingModelId: null });

	return (
		<>
			<Header hideSettings onBack={() => navigate('/archives')}>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Create Archive</span>
			</Header>
			<ArchiveEditor archiveId={null} archive={archive} setArchive={setArchive} onCreated={({ id }) => navigate(`/archives/${id}`, { replace: true })} addToast={addToast} />
		</>
	);
}
