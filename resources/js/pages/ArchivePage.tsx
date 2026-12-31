import { useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import ArchiveEditor from '../components/archives/ArchiveEditor.tsx';
import Header from '../components/Header.tsx';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import { useArchiveQuery } from '../store/archives.ts';
import { toEntryRows } from '../utils/archiveEntries.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { EditedArchive } from '../components/archives/ArchiveEditor.tsx';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { Archive } from '../store/archives.ts';
import type { PageStatus } from '../utils/pageStatus.ts';

interface ArchiveHeaderProps {
	status: PageStatus;
	counter?: string | null;
}

function ArchiveHeader({ status, counter }: ArchiveHeaderProps) {
	const navigate = useNavigate();
	const assistantId = useOutletContext<AssistantContext | undefined>()?.assistantId;

	return (
		<Header
			{...(assistantId
				? { settingsPath: `/assistants/${assistantId}/settings`, menuItems: getAssistantMenuItems(assistantId), onBack: () => void navigate(-1) }
				: { hideSettings: true, onBack: () => void navigate('/archives') })}
			status={status}
			counter={counter}
		>
			<span className="text-fg-2 text-sm tracking-[0.05em]">Archive</span>
		</Header>
	);
}

function ArchiveForm({ saved }: { saved: Archive }) {
	const [archive, setArchive] = useState<EditedArchive>(() => ({
		name: saved.name,
		description: saved.description ?? '',
		retrievalLimit: saved.retrieval_limit,
		entries: toEntryRows(saved.entries),
		removedEntryIds: [],
		draftingModelId: saved.drafting_model_id,
	}));

	return (
		<>
			<ArchiveHeader status={pageStatus()} counter={`ENTRIES: ${archive.entries.length}`} />
			<ArchiveEditor archiveId={saved.id} archive={archive} setArchive={setArchive} />
		</>
	);
}

function ArchiveLoader({ archiveId }: { archiveId: number }) {
	const archive = useArchiveQuery(archiveId);
	const { isLoading, hasFailed } = useFreshAnswer(archive);

	if (archive.data && !isLoading && !hasFailed) return <ArchiveForm saved={archive.data} />;

	return (
		<>
			<ArchiveHeader status={pageStatus({ isLoading })} />
			<div className="flex-1 p-5">
				{isLoading
					? <span className="text-fg-3 text-sm cursor-effect">Loading...</span>
					: <p className="text-danger text-sm">The archive couldn't be loaded. Reload the page to try again.</p>}
			</div>
		</>
	);
}

/** An archive, opened from the list of archives or from inside an assistant that uses it, whose menu it then shows. */
export default function ArchivePage() {
	const context = useOutletContext<AssistantContext | undefined>();
	const params = useParams();
	const archiveId = Number(params.archiveId ?? context?.archiveId);

	if (archiveId) return <ArchiveLoader key={archiveId} archiveId={archiveId} />;

	return (
		<>
			<ArchiveHeader status={pageStatus()} />
			<div className="flex-1 flex items-center justify-center p-5">
				<div className="text-center space-y-2">
					<p className="text-fg-3 text-sm tracking-[0.05em]">There's no archive for this assistant.</p>
					<p className="text-fg-3 text-[0.7rem] tracking-[0.05em]">Assign one from the assistant's edit page.</p>
				</div>
			</div>
		</>
	);
}
