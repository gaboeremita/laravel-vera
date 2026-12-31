import { useState } from 'react';
import { Search, X } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import { route } from 'ziggy-js';
import useArchiveSearch from '../../hooks/useArchiveSearch.js';
import { useAiProviders } from '../../hooks/useProviders.js';
import { api, ensureOk, readJson } from '../../utils/api.js';
import { addDocuments, saveDraftingModel } from '../../utils/archiveDocuments.js';
import { toEntryPayload, toEntryRows } from '../../utils/archiveEntries.js';
import { reportChange } from '../../utils/reportChange.js';
import { DeleteConfirmation } from '../common/ConfirmationModal.jsx';
import { SaveButton } from '../common/FormButtons.jsx';
import NumberField from '../common/fields/NumberField.jsx';
import TextAreaField from '../common/fields/TextAreaField.jsx';
import TextField from '../common/fields/TextField.jsx';
import DocumentsSection from './DocumentsSection.jsx';
import EntryAccordion from './EntryAccordion.jsx';
import NewDocumentsSection from './NewDocumentsSection.jsx';

const toPayload = ({ name, description, retrievalLimit, entries, removedEntryIds }) => ({
	name,
	description,
	retrievalLimit,
	entries: entries.map((entry) => ({ ...(entry.id && { id: entry.id }), ...toEntryPayload(entry) })),
	removedEntryIds,
});

function SearchField({ query, onChange, isSearching }) {
	return (
		<div className="relative">
			<Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-fg-3" />
			<input
				type="text"
				name="search"
				value={query}
				onChange={(event) => onChange(event.target.value)}
				className="w-full bg-bg-1 border border-line-1 text-accent text-sm pl-9 pr-9 py-2 outline-none focus:border-accent/50 transition-colors"
				placeholder="Search entries..."
				aria-label="Search entries"
			/>
			{isSearching && <span className="absolute right-9 top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />}
			{query && (
				<button type="button" onClick={() => onChange('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-3 hover:text-accent transition-colors cursor-pointer">
					<X className="w-4 h-4" />
				</button>
			)}
		</div>
	);
}

/** The name a file is sent under, or `fallback` when the response gives none. */
function sentFilename(response, fallback) {
	return response.headers.get('Content-Disposition')?.match(/filename="?([^"]+)"?/)?.[1] ?? fallback;
}

function saveToDisk(blob, filename) {
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = filename;
	link.click();
	URL.revokeObjectURL(url);
}

/**
 * Edits an archive's name, description, limit and entries, which are saved together,
 * and its documents. An archive without an id is created on its first save,
 * with the files and the drafting model chosen for it.
 */
export default function ArchiveEditor({ archiveId, archive, setArchive, onCreated, addToast }) {
	const { name, description, retrievalLimit, entries } = archive;
	const isNew = archiveId === null;
	const aiProviders = useAiProviders(addToast);
	const [query, setQuery] = useState('');
	const { matches, isSemanticMatch, isSearching } = useArchiveSearch(archiveId, entries, query);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [isSaving, setIsSaving] = useState(false);
	const [isExporting, setIsExporting] = useState(false);
	const allCollapsed = entries.every((entry) => entry.collapsed);

	const change = (changes) => setArchive((current) => ({ ...current, ...changes }));
	const changeEntries = (update) => setArchive((current) => ({ ...current, entries: update(current.entries) }));
	const updateEntry = (uid, changes) => changeEntries((current) => current.map((entry) => (entry.uid === uid ? { ...entry, ...changes } : entry)));
	const addEntry = () => changeEntries((current) => [...current, { uid: crypto.randomUUID(), title: '', content: '', keywords: '', tags: '', collapsed: false }]);

	const confirmDelete = () => {
		changeEntries((current) => current.filter(({ uid }) => uid !== deleteTarget.uid));
		if (deleteTarget.id) setArchive((current) => ({ ...current, removedEntryIds: [...current.removedEntryIds, deleteTarget.id] }));
		setDeleteTarget(null);
	};

	const create = async () => {
		const created = await readJson(await api.post(route('archives.store'), toPayload(archive)));
		const { files, draftingModelId } = archive;
		if (draftingModelId) await reportChange(addToast, { failure: 'Failed to save the drafting model' }, () => saveDraftingModel(created.id, draftingModelId));
		if (files.length > 0) await reportChange(addToast, { failure: 'Failed to add the files' }, async () => addToast(await addDocuments(created.id, files), 'success'));
		onCreated(created);
	};

	const save = () => reportChange(addToast, { success: 'Archive saved', failure: 'Failed to save archive', setIsBusy: setIsSaving }, async () => {
		if (isNew) {
			await create();
			return;
		}

		const saved = await readJson(await api.put(route('archives.update', { archive: archiveId }), toPayload(archive)));
		change({ entries: toEntryRows(saved.entries), removedEntryIds: [] });
	});

	const exportArchive = () => reportChange(addToast, { failure: 'Failed to export archive', setIsBusy: setIsExporting }, async () => {
		const response = await api.get(route('archives.export', { archive: archiveId }));
		await ensureOk(response);
		saveToDisk(await response.blob(), sentFilename(response, `${name || 'archive'}.md`));
	});

	return (
		<>
			<div className="flex-1 overflow-y-auto p-5 custom-scrollbar space-y-6">
				<div className="space-y-3">
					<div className="flex items-end gap-3">
						<div className="flex-1">
							<TextField label="Name" value={name} onChange={(value) => change({ name: value })} maxLength={100} placeholder="e.g. The Bridge Universe" />
						</div>
						{!isNew && (
							<button type="button" onClick={exportArchive} disabled={isExporting} className="button-primary shrink-0">
								{isExporting ? 'EXPORTING...' : 'EXPORT ARCHIVE'}
							</button>
						)}
					</div>
					<TextAreaField label="Description" value={description} onChange={(value) => change({ description: value })} placeholder="Describe this archive..." />
					<NumberField label="Entries per message" hint="(how many related entries an assistant gets at most)" min={1} step={1} value={retrievalLimit} onChange={(value) => change({ retrievalLimit: value })} />
				</div>

				<hr className="border-t border-line-1" />

				{isNew ? (
					<NewDocumentsSection
						aiProviders={aiProviders}
						files={archive.files}
						onFilesChange={(files) => change({ files })}
						isSaving={isSaving}
						draftingModelId={archive.draftingModelId}
						onDraftingModelChange={(draftingModelId) => change({ draftingModelId })}
					/>
				) : (
					<DocumentsSection
						aiProviders={aiProviders}
						archiveId={archiveId}
						draftingModelId={archive.draftingModelId}
						onDraftingModelChange={(draftingModelId) => change({ draftingModelId })}
						addToast={addToast}
					/>
				)}

				<hr className="border-t border-line-1" />

				{!isNew && <SearchField query={query} onChange={setQuery} isSearching={isSearching} />}

				<div>
					<div className="flex items-center justify-between mb-3">
						<span className="text-fg-3 text-[0.7rem] tracking-[0.15em] uppercase">Entries ({matches.length})</span>
						{entries.length > 0 && (
							<button type="button" onClick={() => changeEntries((current) => current.map((entry) => ({ ...entry, collapsed: !allCollapsed })))} className="button-primary">
								{allCollapsed ? 'EXPAND ALL' : 'COLLAPSE ALL'}
							</button>
						)}
					</div>

					<AnimatePresence initial={false}>
						{matches.map((entry) => (
							<EntryAccordion
								key={entry.uid}
								entry={entry}
								index={entries.indexOf(entry)}
								isSemanticMatch={isSemanticMatch(entry)}
								onUpdate={(changes) => updateEntry(entry.uid, changes)}
								onDelete={() => setDeleteTarget(entry)}
							/>
						))}
					</AnimatePresence>

					{matches.length === 0 && (
						<p className="text-fg-3 text-sm text-center py-8">{entries.length === 0 ? 'No entries yet.' : 'No entries match your search.'}</p>
					)}

					<button
						type="button"
						onClick={addEntry}
						className="w-full border border-dashed border-line-1 text-success text-[0.75rem] tracking-[0.1em] cursor-pointer hover:border-success/50 hover:bg-green-400/5 transition-colors py-3 mt-4"
					>
						+ ADD ENTRY
					</button>
				</div>
			</div>

			<div className="px-5 py-3 border-t border-line-1 shrink-0">
				<SaveButton onClick={save} disabled={isSaving || !name.trim() || !description.trim() || !(Number.isInteger(retrievalLimit) && retrievalLimit > 0)} className="w-full">
					{isSaving ? 'SAVING...' : 'SAVE ARCHIVE'}
				</SaveButton>
			</div>

			{deleteTarget && (
				<DeleteConfirmation
					title="Delete entry"
					message={`Delete entry "${deleteTarget.title || `Entry ${entries.indexOf(deleteTarget) + 1}`}"?`}
					onConfirm={confirmDelete}
					onCancel={() => setDeleteTarget(null)}
				/>
			)}
		</>
	);
}
