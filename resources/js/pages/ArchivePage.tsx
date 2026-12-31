import { useCallback } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import ArchiveEditor from '../components/archives/ArchiveEditor.tsx';
import Header from '../components/Header.tsx';
import useServerData from '../hooks/useServerData.ts';
import { api, readJson } from '../utils/api.ts';
import { toEntryRows } from '../utils/archiveEntries.ts';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import { pageStatus } from '../utils/pageStatus.ts';
import type { EditedArchive } from '../components/archives/ArchiveEditor.tsx';
import type { OptionalAssistantContext } from '../layouts/AssistantLayout.tsx';
import type { ArchiveEntry } from '../utils/archiveEntries.ts';
import type { PageStatus } from '../utils/pageStatus.ts';

/** An archive as the server sends it, with its entries. */
interface SavedArchive {
	name: string;
	description: string | null;
	entries: ArchiveEntry[];
	retrieval_limit: number | null;
	drafting_model_id: number | null;
}

interface ArchiveHeaderProps {
	status: PageStatus;
	counter?: string | null;
}

function ArchiveHeader({ status, counter }: ArchiveHeaderProps) {
	const navigate = useNavigate();
	const { assistantId } = useOutletContext<OptionalAssistantContext>();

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

function ArchiveLoader({ archiveId }: { archiveId: number | string }) {
	const { addToast } = useOutletContext<OptionalAssistantContext>();
	const load = useCallback(async () => {
		const { name, description, entries, retrieval_limit: retrievalLimit, drafting_model_id: draftingModelId } = await readJson<SavedArchive>(await api.get(route('archives.show', { archive: archiveId })));
		return { name, description: description ?? '', retrievalLimit, entries: toEntryRows(entries), removedEntryIds: [], draftingModelId };
	}, [archiveId]);
	const { data: archive, setData: setArchive, isLoading } = useServerData<EditedArchive | null>(load, { initial: null, failure: 'Failed to load archive', addToast });

	return (
		<>
			<ArchiveHeader status={pageStatus({ isLoading })} counter={archive ? `ENTRIES: ${archive.entries.length}` : null} />
			{archive ? (
				<ArchiveEditor archiveId={archiveId} archive={archive} setArchive={(update) => setArchive((current) => current && update(current))} addToast={addToast} />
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
	const context = useOutletContext<OptionalAssistantContext>();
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
