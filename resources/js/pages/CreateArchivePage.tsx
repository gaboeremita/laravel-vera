import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import ArchiveEditor from '../components/archives/ArchiveEditor.tsx';
import Header from '../components/Header.tsx';
import type { EditedArchive } from '../components/archives/ArchiveEditor.tsx';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';

export default function CreateArchivePage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const [archive, setArchive] = useState<EditedArchive>({ name: '', description: '', retrievalLimit: 5, entries: [], removedEntryIds: [], files: [], draftingModelId: null });

	return (
		<>
			<Header hideSettings onBack={() => void navigate('/archives')}>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Create Archive</span>
			</Header>
			<ArchiveEditor archiveId={null} archive={archive} setArchive={setArchive} onCreated={({ id }) => void navigate(`/archives/${id}`, { replace: true })} addToast={addToast} />
		</>
	);
}
