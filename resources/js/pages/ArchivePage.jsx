import { useCallback, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { Search, X } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import EntryAccordion from '../components/archives/EntryAccordion.jsx';
import { DeleteConfirmation } from '../components/common/ConfirmationModal.jsx';
import { SaveButton } from '../components/common/FormButtons.jsx';
import TextAreaField from '../components/common/fields/TextAreaField.jsx';
import TextField from '../components/common/fields/TextField.jsx';
import Header from '../components/Header.jsx';
import useArchiveSearch from '../hooks/useArchiveSearch.js';
import useServerData from '../hooks/useServerData.js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';
import { pageStatus } from '../utils/pageStatus.js';
import { reportChange } from '../utils/reportChange.js';

const splitList = (text) => text.split(',').map((part) => part.trim()).filter(Boolean);

const toRows = (entries) => entries.map((entry) => ({
	id: entry.id,
	uid: crypto.randomUUID(),
	title: entry.title,
	content: entry.content,
	keywords: (entry.keywords ?? []).join(', '),
	tags: (entry.tags ?? []).map((tag) => tag.name).join(', '),
	collapsed: true,
}));

const toPayload = ({ name, description, entries }) => ({
	name,
	description,
	entries: entries.map(({ id, title, content, keywords, tags }) => ({ ...(id && { id }), title, content, keywords: splitList(keywords), tags: splitList(tags) })),
});

function ArchiveHeader({ status, counter }) {
	const navigate = useNavigate();
	const { assistantId } = useOutletContext();

	return (
		<Header settingsPath={`/assistants/${assistantId}/settings`} menuItems={getAssistantMenuItems(assistantId)} status={status} counter={counter} onBack={() => navigate(-1)}>
			<span className="text-fg-2 text-sm tracking-[0.05em]">Archive</span>
		</Header>
	);
}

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

function ArchiveEditor({ archiveId, archive, setArchive, addToast }) {
	const { name, description, entries } = archive;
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
		setDeleteTarget(null);
	};

	const save = () => reportChange(addToast, { success: 'Archive saved', failure: 'Failed to save archive', setIsBusy: setIsSaving }, async () => {
		const saved = await readJson(await api.put(route('archives.update', { archive: archiveId }), toPayload(archive)));
		change({ entries: toRows(saved.entries) });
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
						<button type="button" onClick={exportArchive} disabled={isExporting} className="button-primary shrink-0">
							{isExporting ? 'EXPORTING...' : 'EXPORT ARCHIVE'}
						</button>
					</div>
					<TextAreaField label="Description" value={description} onChange={(value) => change({ description: value })} placeholder="Describe this archive..." />
				</div>

				<hr className="border-t border-line-1" />

				<SearchField query={query} onChange={setQuery} isSearching={isSearching} />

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
				<SaveButton onClick={save} disabled={isSaving || !name.trim() || !description.trim()} className="w-full">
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

function ArchiveLoader({ archiveId }) {
	const { addToast } = useOutletContext();
	const load = useCallback(async () => {
		const { name, description, entries } = await readJson(await api.get(route('archives.show', { archive: archiveId })));
		return { name: name ?? '', description: description ?? '', entries: toRows(entries) };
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

export default function ArchivePage() {
	const { archiveId } = useOutletContext();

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
