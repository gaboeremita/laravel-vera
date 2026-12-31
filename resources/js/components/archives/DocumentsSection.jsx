import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { route } from 'ziggy-js';
import useReloadWhile from '../../hooks/useReloadWhile.js';
import useServerData from '../../hooks/useServerData.js';
import { api, ensureOk, readJson } from '../../utils/api.js';
import { addDocuments, draftAllDocuments, saveDraftingModel } from '../../utils/archiveDocuments.js';
import { fileSize } from '../../utils/fileSize.js';
import { reportChange } from '../../utils/reportChange.js';
import { timeAgo } from '../../utils/timeAgo.js';
import ConfirmationModal, { DeleteConfirmation } from '../common/ConfirmationModal.jsx';
import { TableCell } from '../common/Table.jsx';
import DocumentsPanel, { DocumentRow } from './DocumentsPanel.jsx';
import DraftingStatus from './DraftingStatus.jsx';

const ADD_OPTIONS = [
	{ label: 'ADD', value: 'add' },
	{ label: 'REPLACE ALL', value: 'replaceAll', destructive: true },
	{ label: 'CANCEL', value: 'cancel', cancel: true },
];

function draftAllLabel({ documents, hasUndrafted, isDrafting }) {
	if (hasUndrafted || documents.length === 0) return 'DRAFT ALL';

	return isDrafting ? 'DRAFTING...' : 'ALL DRAFTED';
}

/** The Markdown files of an archive and the model that drafts entries from them. Every change here takes effect at once. */
export default function DocumentsSection({ archiveId, aiProviders, draftingModelId, onDraftingModelChange, addToast }) {
	const load = useCallback(async () => readJson(await api.get(route('archives.documents.index', { archive: archiveId }))), [archiveId]);
	const { data: documents, setData: setDocuments, isLoading, reload } = useServerData(load, { initial: [], failure: 'Failed to load documents', addToast });
	const [pickedFiles, setPickedFiles] = useState(null);
	const [isAdding, setIsAdding] = useState(false);
	const [isStarting, setIsStarting] = useState(false);
	const [deleteTarget, setDeleteTarget] = useState(null);

	const hasUndrafted = documents.some(({ draftingStatus }) => draftingStatus === null || draftingStatus === 'failed');
	const isDrafting = documents.some(({ draftingStatus }) => draftingStatus === 'drafting');

	useReloadWhile(isDrafting, reload);

	const chooseModel = (id) => reportChange(addToast, { success: 'Drafting model saved', failure: 'Failed to save the drafting model' }, async () => {
		await saveDraftingModel(archiveId, id);
		onDraftingModelChange(id);
	});

	const add = (files, replacesAll) => reportChange(addToast, { failure: 'Failed to add the files', setIsBusy: setIsAdding }, async () => {
		addToast(await addDocuments(archiveId, files, replacesAll), 'success');
		await reload();
	});

	const draftAll = () => reportChange(addToast, { failure: 'Failed to draft the documents', setIsBusy: setIsStarting }, async () => {
		addToast(await draftAllDocuments(archiveId), 'success');
		await reload();
	});

	const pick = (files) => (documents.length > 0 ? setPickedFiles(files) : void add(files, false));

	const choose = (choice) => {
		setPickedFiles(null);
		if (choice !== 'cancel') void add(pickedFiles, choice === 'replaceAll');
	};

	const confirmDelete = () => reportChange(addToast, { success: 'Document deleted', failure: 'Failed to delete document' }, async () => {
		setDeleteTarget(null);
		await ensureOk(await api.delete(route('archives.documents.destroy', { archive: archiveId, document: deleteTarget.id })));
		setDocuments((current) => current.filter(({ id }) => id !== deleteTarget.id));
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
				onDraftingModelChange={chooseModel}
				actions={
					<button type="button" onClick={draftAll} disabled={!hasUndrafted || isStarting || isAdding} className="button-primary">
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
			{deleteTarget && <DeleteConfirmation title="Delete document" message={`Delete "${deleteTarget.name}"?`} onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}
		</>
	);
}
