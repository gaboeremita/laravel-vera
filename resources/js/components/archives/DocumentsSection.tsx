import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { route } from 'ziggy-js';
import useReloadWhile from '../../hooks/useReloadWhile.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import type { ArchiveDocument } from '../../types/archives.ts';
import { api, ensureOk, readJson } from '../../utils/api.ts';
import { addDocuments, draftAllDocuments, saveDraftingModel } from '../../utils/archiveDocuments.ts';
import { fileSize } from '../../utils/fileSize.ts';
import { reportChange } from '../../utils/reportChange.ts';
import { timeAgo } from '../../utils/timeAgo.ts';
import ConfirmationModal, { DeleteConfirmation } from '../common/ConfirmationModal.tsx';
import type { ModalOption } from '../common/ConfirmationModal.tsx';
import { TableCell } from '../common/Table.tsx';
import DocumentsPanel, { DocumentRow } from './DocumentsPanel.tsx';
import type { DraftingModelChoice } from './DocumentsPanel.tsx';
import DraftingStatus from './DraftingStatus.tsx';

type AddChoice = 'add' | 'replaceAll' | 'cancel';

interface DocumentsSectionProps extends DraftingModelChoice {
	archiveId: number | string;
	addToast: AddToast;
}

interface DraftingProgress {
	documents: ArchiveDocument[];
	hasUndrafted: boolean;
	isDrafting: boolean;
}

const ADD_OPTIONS: ModalOption<AddChoice>[] = [
	{ label: 'ADD', value: 'add' },
	{ label: 'REPLACE ALL', value: 'replaceAll', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

function draftAllLabel({ documents, hasUndrafted, isDrafting }: DraftingProgress) {
	if (hasUndrafted || documents.length === 0) return 'DRAFT ALL';

	return isDrafting ? 'DRAFTING...' : 'ALL DRAFTED';
}

/** The Markdown files of an archive and the model that drafts entries from them. Every change here takes effect at once. */
export default function DocumentsSection({ archiveId, aiProviders, draftingModelId, onDraftingModelChange, addToast }: DocumentsSectionProps) {
	const load = useCallback(async () => readJson<ArchiveDocument[]>(await api.get(route('archives.documents.index', { archive: archiveId }))), [archiveId]);
	const { data: documents, setData: setDocuments, isLoading, reload } = useServerData(load, { initial: [], failure: 'Failed to load documents', addToast });
	const [pickedFiles, setPickedFiles] = useState<File[] | null>(null);
	const [isAdding, setIsAdding] = useState(false);
	const [isStarting, setIsStarting] = useState(false);
	const [deleteTarget, setDeleteTarget] = useState<ArchiveDocument | null>(null);

	const hasUndrafted = documents.some(({ draftingStatus }) => draftingStatus === null || draftingStatus === 'failed');
	const isDrafting = documents.some(({ draftingStatus }) => draftingStatus === 'drafting');

	useReloadWhile(isDrafting, reload);

	const chooseModel = (id: number | null) => reportChange(addToast, { success: 'Drafting model saved', failure: 'Failed to save the drafting model' }, async () => {
		await saveDraftingModel(archiveId, id);
		onDraftingModelChange(id);
	});

	const add = (files: File[], replacesAll: boolean) => reportChange(addToast, { failure: 'Failed to add the files', setIsBusy: setIsAdding }, async () => {
		addToast(await addDocuments(archiveId, files, replacesAll), 'success');
		await reload();
	});

	const draftAll = () => reportChange(addToast, { failure: 'Failed to draft the documents', setIsBusy: setIsStarting }, async () => {
		addToast(await draftAllDocuments(archiveId), 'success');
		await reload();
	});

	const pick = (files: File[]) => (documents.length > 0 ? setPickedFiles(files) : void add(files, false));

	const choose = (choice: AddChoice) => {
		setPickedFiles(null);
		if (pickedFiles && choice !== 'cancel') void add(pickedFiles, choice === 'replaceAll');
	};

	const deleteDocument = (document: ArchiveDocument) => reportChange(addToast, { success: 'Document deleted', failure: 'Failed to delete document' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('archives.documents.destroy', { archive: archiveId, document: document.id })));
		setDocuments((current) => current.filter(({ id }) => id !== document.id));
	});

	return (
		<>
			<DocumentsPanel
				aiProviders={aiProviders}
				count={documents.length}
				columns={['Name', 'Size', 'Updated', 'Entries']}
				isLoading={isLoading}
				isAdding={isAdding}
				onPick={pick}
				draftingModelId={draftingModelId}
				onDraftingModelChange={(id) => void chooseModel(id)}
				actions={
					<button type="button" onClick={() => void draftAll()} disabled={!hasUndrafted || isStarting || isAdding} className="button-primary">
						{isStarting ? 'STARTING...' : draftAllLabel({ documents, hasUndrafted, isDrafting })}
					</button>
				}
			>
				{documents.map((document) => (
					<DocumentRow key={document.id} removeLabel={`Delete ${document.name}`} onRemove={() => setDeleteTarget(document)}>
						<TableCell>
							<Link to={`/archives/${archiveId}/documents/${document.id}`} className="text-accent hover:underline">{document.name}</Link>
						</TableCell>
						<TableCell>{fileSize(document.size)}</TableCell>
						<TableCell>{timeAgo(document.updatedAt)}</TableCell>
						<TableCell><DraftingStatus status={document.draftingStatus} draftCount={document.draftCount} /></TableCell>
					</DocumentRow>
				))}
			</DocumentsPanel>

			{pickedFiles && (
				<ConfirmationModal
					title="Add files"
					message="Add them to the documents already here, or replace all of those? Adding replaces only the ones with the same name. Entries stay either way."
					options={ADD_OPTIONS}
					onSelect={choose}
				/>
			)}
			{deleteTarget && <DeleteConfirmation title="Delete document" message={`Delete "${deleteTarget.name}"?`} onConfirm={() => void deleteDocument(deleteTarget)} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
