import { useCallback } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import ArchiveEditor from '../components/archives/ArchiveEditor.jsx';
import Header from '../components/Header.jsx';
import useServerData from '../hooks/useServerData.js';
import { api, readJson } from '../utils/api.js';
import { toEntryRows } from '../utils/archiveEntries.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { pageStatus } from '../utils/pageStatus.js';

function ArchiveHeader({ status, counter }) {
	const navigate = useNavigate();
	const { assistantId } = useOutletContext();

	return (
		<Header
			{...(assistantId
				? { settingsPath: `/assistants/${assistantId}/settings`, menuItems: getAssistantMenuItems(assistantId), onBack: () => navigate(-1) }
				: { hideSettings: true, onBack: () => navigate('/archives') })}
			status={status}
			counter={counter}
		>
			<span className="text-fg-2 text-sm tracking-[0.05em]">Archive</span>
		</Header>
	);
}

function ArchiveLoader({ archiveId }) {
	const { addToast } = useOutletContext();
	const load = useCallback(async () => {
		const { name, description, entries, retrieval_limit: retrievalLimit, drafting_model_id: draftingModelId } = await readJson(await api.get(route('archives.show', { archive: archiveId })));
		return { name: name ?? '', description: description ?? '', retrievalLimit, entries: toEntryRows(entries), removedEntryIds: [], draftingModelId };
	}, [archiveId]);
	const { data: archive, setData: setArchive, isLoading } = useServerData(load, { initial: null, failure: 'Failed to load archive', addToast });

	return (
		<>
			<ArchiveHeader status={pageStatus({ isLoading })} counter={archive ? `ENTRIES: ${archive.entries.length}` : null} />
			{archive ? (
				<ArchiveEditor archiveId={archiveId} archive={archive} setArchive={setArchive} addToast={addToast} />
			) : (
				<div className="flex-1 p-5">
					{isLoading
						? <span className="text-fg-3 text-sm cursor-effect">Loading...</span>
						: <p className="text-danger text-sm">The archive couldn't be loaded. Reload the page to try again.</p>}
				</div>
			)}
		</>
	);
}

/** An archive, opened from the list of archives or from inside an assistant that uses it, whose menu it then shows. */
export default function ArchivePage() {
	const context = useOutletContext();
	const params = useParams();
	const archiveId = params.archiveId ?? context.archiveId;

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
