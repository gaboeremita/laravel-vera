import { useState } from 'react';
import { Link } from 'react-router-dom';
import useReloadWhile from '../../hooks/useReloadWhile.ts';
import { useSaveDraftingModelMutation } from '../../store/archives.ts';
import { useAddDocumentsMutation, useDeleteDocumentMutation, useDocumentsQuery, useDraftAllDocumentsMutation } from '../../store/documents.ts';
import type { ArchiveDocument } from '../../types/archives.ts';
import { fileSize } from '../../utils/fileSize.ts';
import { timeAgo } from '../../utils/timeAgo.ts';
import ConfirmationModal, { DeleteConfirmation } from '../common/ConfirmationModal.tsx';
import type { ModalOption } from '../common/ConfirmationModal.tsx';
import { TableCell } from '../common/Table.tsx';
import DocumentsPanel, { DocumentRow } from './DocumentsPanel.tsx';
import type { DraftingModelChoice } from './DocumentsPanel.tsx';
import DraftingStatus from './DraftingStatus.tsx';

type AddChoice = 'add' | 'replaceAll' | 'cancel';

interface DocumentsSectionProps extends DraftingModelChoice {
	archiveId: number;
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
export default function DocumentsSection({ archiveId, aiProviders, draftingModelId, onDraftingModelChange }: DocumentsSectionProps) {
	const { data: documents = [], isLoading, refetch } = useDocumentsQuery(archiveId);
	const [saveDraftingModel] = useSaveDraftingModelMutation();
	const [addDocuments, { isLoading: isAdding }] = useAddDocumentsMutation();
	const [draftAllDocuments, { isLoading: isStarting }] = useDraftAllDocumentsMutation();
	const [deleteDocument] = useDeleteDocumentMutation();
	const [pickedFiles, setPickedFiles] = useState<File[] | null>(null);
	const [deleteTarget, setDeleteTarget] = useState<ArchiveDocument | null>(null);

	const hasUndrafted = documents.some(({ draftingStatus }) => draftingStatus === null || draftingStatus === 'failed');
	const isDrafting = documents.some(({ draftingStatus }) => draftingStatus === 'drafting');

	useReloadWhile(isDrafting, refetch);

	const chooseModel = async (id: number | null) => {
		const { error } = await saveDraftingModel({ archiveId, draftingModelId: id, success: 'Drafting model saved' });
		if (!error) onDraftingModelChange(id);
	};

	const pick = (files: File[]) => (documents.length > 0 ? setPickedFiles(files) : void addDocuments({ archiveId, files }));

	const choose = (choice: AddChoice) => {
		setPickedFiles(null);
		if (pickedFiles && choice !== 'cancel') void addDocuments({ archiveId, files: pickedFiles, replacesAll: choice === 'replaceAll' });
	};

	const confirmDelete = (document: ArchiveDocument) => {
		setDeleteTarget(null);
		void deleteDocument({ archiveId, documentId: document.id });
	};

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
					<button type="button" onClick={() => void draftAllDocuments(archiveId)} disabled={!hasUndrafted || isStarting || isAdding} className="button-primary">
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
			{deleteTarget && <DeleteConfirmation title="Delete document" message={`Delete "${deleteTarget.name}"?`} onConfirm={() => confirmDelete(deleteTarget)} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
