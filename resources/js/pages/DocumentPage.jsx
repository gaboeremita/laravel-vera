import { useCallback, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { route } from 'ziggy-js';
import DraftCard from '../components/archives/DraftCard.jsx';
import DraftingStatus from '../components/archives/DraftingStatus.jsx';
import CollapsibleSection from '../components/common/CollapsibleSection.jsx';
import ConfirmationModal from '../components/common/ConfirmationModal.jsx';
import Markdown from '../components/common/Markdown.jsx';
import Header from '../components/Header.jsx';
import useReloadWhile from '../hooks/useReloadWhile.js';
import useServerData from '../hooks/useServerData.js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { counted } from '../utils/counted.js';
import { pageStatus } from '../utils/pageStatus.js';
import { reportChange } from '../utils/reportChange.js';

const REDRAFT_OPTIONS = [
	{ label: 'DRAFT AGAIN', value: 'draft', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

/** A document of an archive, where the user reviews the entries drafted from it. */
export default function DocumentPage() {
	const navigate = useNavigate();
	const { addToast } = useOutletContext();
	const { archiveId, documentId } = useParams();
	const load = useCallback(async () => {
		const params = { archive: archiveId, document: documentId };
		const [document, drafts] = await Promise.all([
			api.get(route('archives.documents.show', params)).then(readJson),
			api.get(route('archives.documents.drafts.index', params)).then(readJson),
		]);
		return { document, drafts };
	}, [archiveId, documentId]);
	const { data, isLoading, reload } = useServerData(load, { initial: null, failure: 'Failed to load the document', addToast });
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

	const confirmRedraft = (choice) => {
		setIsConfirming(false);
		if (choice === 'draft') void startDrafting();
	};

	return (
		<>
			<Header hideSettings onBack={() => navigate(-1)} status={pageStatus({ isLoading })} counter={data ? `DRAFTS: ${drafts.length}` : null}>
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
