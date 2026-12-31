import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from './api.ts';
import { counted } from './counted.ts';

/** Adds Markdown files, or compressed ones with them inside, to an archive. Returns what to tell the user about it. */
export async function addDocuments(archiveId: number | string, files: File[], replacesAll = false): Promise<string> {
	const formData = new FormData();
	files.forEach((file) => formData.append('files[]', file));
	formData.append('fileCount', String(files.length));
	formData.append('replacesAll', replacesAll ? '1' : '0');

	const { saved, skipped } = await readJson<{ saved: number; skipped: number }>(await api.postForm(route('archives.documents.store', { archive: archiveId }), formData));

	return `${counted(saved, 'document')} added.${skipped > 0 ? ` ${counted(skipped, 'other file')} skipped.` : ''}`;
}

/** Starts drafting the entries of every document of an archive not drafted yet. Returns what to tell the user about it. */
export async function draftAllDocuments(archiveId: number | string): Promise<string> {
	const { started, refused, reasons } = await readJson<{ started: number; refused: number; reasons: string[] }>(await api.post(route('archives.drafts.store', { archive: archiveId })));

	return `Drafting ${counted(started, 'document')}.${refused > 0 ? ` ${counted(refused, 'other document')} couldn't be drafted: ${reasons.join(' ')}` : ''}`;
}

export async function saveDraftingModel(archiveId: number | string, draftingModelId: number | null): Promise<void> {
	await ensureOk(await api.put(route('archives.drafting-model.update', { archive: archiveId }), { draftingModelId }));
}
