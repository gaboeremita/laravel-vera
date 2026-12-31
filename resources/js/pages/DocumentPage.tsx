import { useCallback, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import DraftCard from '../components/archives/DraftCard.tsx';
import DraftingStatus from '../components/archives/DraftingStatus.tsx';
import CollapsibleSection from '../components/common/CollapsibleSection.tsx';
import ConfirmationModal from '../components/common/ConfirmationModal.tsx';
import Markdown from '../components/common/Markdown.tsx';
import Header from '../components/Header.tsx';
import useReloadWhile from '../hooks/useReloadWhile.ts';
import useServerData from '../hooks/useServerData.ts';
import { api, ensureOk, readJson } from '../utils/api.ts';
import { counted } from '../utils/counted.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { ModalOption } from '../components/common/ConfirmationModal.tsx';
import type { LayoutContext } from '../layouts/AuthenticatedLayout.tsx';
import type { ArchiveDocument, EntryDraft } from '../types/archives.ts';

type RedraftChoice = 'draft' | 'cancel';

/** A document opened on its own, with its text. */
interface OpenDocument extends Pick<ArchiveDocument, 'id' | 'name' | 'updatedAt' | 'draftingStatus'> {
	content: string;
	draftingError: string | null;
}

interface DocumentReview {
	document: OpenDocument;
	drafts: EntryDraft[];
}

const REDRAFT_OPTIONS: ModalOption<RedraftChoice>[] = [
	{ label: 'DRAFT AGAIN', value: 'draft', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

/** A document of an archive, where the user reviews the entries drafted from it. */
export default function DocumentPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext<LayoutContext>();
	const { archiveId, documentId } = useParams() as { archiveId: string; documentId: string };
	const load = useCallback(async () => {
		const params = { archive: archiveId, document: documentId };
		const [document, drafts] = await Promise.all([
			api.get(route('archives.documents.show', params)).then((response) => readJson<OpenDocument>(response)),
			api.get(route('archives.documents.drafts.index', params)).then((response) => readJson<EntryDraft[]>(response)),
		]);
		return { document, drafts };
	}, [archiveId, documentId]);
	const { data, isLoading, reload } = useServerData<DocumentReview | null>(load, { initial: null, failure: 'Failed to load the document', addToast });
	const [isStarting, setIsStarting] = useState(false);
	const [isConfirming, setIsConfirming] = useState(false);
	const isDrafting = data?.document.draftingStatus === 'drafting';
	// Drafts written so far only count once every part is done.
	const drafts = isDrafting ? [] : data?.drafts ?? [];

	useReloadWhile(isDrafting, reload);

	const startDrafting = () => reportChange(addToast, { failure: 'Failed to draft the entries', setIsBusy: setIsStarting }, async () => {
		await ensureOk(await api.post(route('archives.documents.drafts.store', { archive: archiveId, document: documentId })));
		await reload();
	});

	const confirmRedraft = (choice: RedraftChoice) => {
		setIsConfirming(false);
		if (choice === 'draft') void startDrafting();
	};

	return (
		<>
			<Header hideSettings onBack={() => void navigate(-1)} status={pageStatus({ isLoading })} counter={data ? `DRAFTS: ${drafts.length}` : null}>
				<span className="text-fg-2 text-sm tracking-[0.05em]">{data?.document.name ?? 'Document'}</span>
			</Header>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-6">
				{data ? (
					<>
						<CollapsibleSection title="Document text">
							<div className="text-fg-1 text-sm border border-line-1 p-4"><Markdown>{data.document.content}</Markdown></div>
						</CollapsibleSection>

						<div className="flex items-center justify-between gap-3">
							<DraftingStatus status={data.document.draftingStatus} draftCount={drafts.length} />
							<button type="button" onClick={() => (drafts.length > 0 ? setIsConfirming(true) : void startDrafting())} disabled={isStarting || isDrafting} className="button-primary">
								{isDrafting ? 'DRAFTING...' : 'DRAFT ENTRIES'}
							</button>
						</div>
						{data.document.draftingError && <p className="text-danger text-sm">{data.document.draftingError}</p>}

						{drafts.map((draft) => (
							<DraftCard key={draft.id} draft={draft} routeParams={{ archive: archiveId, document: documentId }} onResolved={reload} addToast={addToast} />
						))}
					</>
				) : (
					<p className="text-fg-3 text-sm">{isLoading ? 'Loading...' : "The document couldn't be loaded. Reload the page to try again."}</p>
				)}
			</div>

			{isConfirming && (
				<ConfirmationModal
					title="Draft again"
					message={`Draft this document again? The ${counted(drafts.length, 'draft')} left to review will be deleted. Entries you accepted stay.`}
					options={REDRAFT_OPTIONS}
					onSelect={confirmRedraft}
				/>
			)}
		</>
	);
}
