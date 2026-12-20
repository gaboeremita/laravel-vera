import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from './api.js';
import { counted } from './counted.js';

/** Adds Markdown files, or compressed ones with them inside, to an archive. Returns what to tell the user about it. */
export async function addDocuments(archiveId, files, replacesAll = false) {
	const formData = new FormData();
	files.forEach((file) => formData.append('files[]', file));
	formData.append('fileCount', files.length);
	formData.append('replacesAll', replacesAll ? 1 : 0);

	const { saved, skipped } = await readJson(await api.postForm(route('archives.documents.store', { archive: archiveId }), formData));

	return `${counted(saved, 'document')} added.${skipped > 0 ? ` ${counted(skipped, 'other file')} skipped.` : ''}`;
}

/** Starts drafting the entries of every document of an archive not drafted yet. Returns what to tell the user about it. */
export async function draftAllDocuments(archiveId) {
	const { started, refused, reasons } = await readJson(await api.post(route('archives.drafts.store', { archive: archiveId })));

	return `Drafting ${counted(started, 'document')}.${refused > 0 ? ` ${counted(refused, 'other document')} couldn't be drafted: ${reasons.join(' ')}` : ''}`;
}

export async function saveDraftingModel(archiveId, draftingModelId) {
	await ensureOk(await api.put(route('archives.drafting-model.update', { archive: archiveId }), { draftingModelId }));
}
