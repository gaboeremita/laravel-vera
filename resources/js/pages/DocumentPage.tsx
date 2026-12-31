import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import DraftCard from '../components/archives/DraftCard.tsx';
import DraftingStatus from '../components/archives/DraftingStatus.tsx';
import CollapsibleSection from '../components/common/CollapsibleSection.tsx';
import ConfirmationModal from '../components/common/ConfirmationModal.tsx';
import Markdown from '../components/common/Markdown.tsx';
import Header from '../components/Header.tsx';
import useReloadWhile from '../hooks/useReloadWhile.ts';
import { useDocumentReviewQuery, useDraftDocumentMutation } from '../store/documents.ts';
import { counted } from '../utils/counted.ts';
import { pageStatus } from '../utils/pageStatus.ts';
import type { ModalOption } from '../components/common/ConfirmationModal.tsx';

type RedraftChoice = 'draft' | 'cancel';

const REDRAFT_OPTIONS: ModalOption<RedraftChoice>[] = [
	{ label: 'DRAFT AGAIN', value: 'draft', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

/** A document of an archive, where the user reviews the entries drafted from it. */
export default function DocumentPage() {
	const navigate = useNavigate();
	const params = useParams();
	const place = { archiveId: Number(params.archiveId), documentId: Number(params.documentId) };
	const { currentData: data, isLoading, isFetching, refetch } = useDocumentReviewQuery(place);
	const [draftDocument, { isLoading: isStarting }] = useDraftDocumentMutation();
	const [isConfirming, setIsConfirming] = useState(false);
	const isDrafting = data?.document.draftingStatus === 'drafting';
	// Drafts written so far only count once every part is done.
	const drafts = isDrafting ? [] : data?.drafts ?? [];

	useReloadWhile(isDrafting, refetch);

	const confirmRedraft = (choice: RedraftChoice) => {
		setIsConfirming(false);
		if (choice === 'draft') void draftDocument(place);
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
							<button type="button" onClick={() => (drafts.length > 0 ? setIsConfirming(true) : void draftDocument(place))} disabled={isStarting || isFetching || isDrafting} className="button-primary">
								{isDrafting ? 'DRAFTING...' : 'DRAFT ENTRIES'}
							</button>
						</div>
						{data.document.draftingError && <p className="text-danger text-sm">{data.document.draftingError}</p>}

						{drafts.map((draft) => (
							<DraftCard key={draft.id} draft={draft} place={place} />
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
