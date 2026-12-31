import { route } from 'ziggy-js';
import type { ArchiveDocument, EntryDraft } from '../types/archives.ts';
import { toFormData } from '../utils/api.ts';
import type { EntryPayload } from '../utils/archiveEntries.ts';
import { counted } from '../utils/counted.ts';
import { serverApi } from './serverApi.ts';

/** A document opened on its own, with its text. */
interface OpenDocument extends Pick<ArchiveDocument, 'id' | 'name' | 'updatedAt' | 'draftingStatus'> {
	content: string;
	draftingError: string | null;
}

interface DocumentReview {
	document: OpenDocument;
	drafts: EntryDraft[];
}

export interface DocumentOfArchive {
	archiveId: number;
	documentId: number;
}

interface NewDocuments {
	archiveId: number;
	files: File[];
	replacesAll?: boolean;
}

interface AcceptedDraft extends DocumentOfArchive {
	draftId: number;
	entry: EntryPayload;
	replacedEntryId: number | null;
}

interface AddedDocuments {
	saved: number;
	skipped: number;
}

interface StartedDrafting {
	started: number;
	refused: number;
	reasons: string[];
}

function documentsForm({ files, replacesAll = false }: NewDocuments) {
	const form = toFormData({ fileCount: files.length, replacesAll: replacesAll ? '1' : '0' });
	files.forEach((file) => form.append('files[]', file));
	return form;
}

const addedText = ({ saved, skipped }: AddedDocuments) => `${counted(saved, 'document')} added.${skipped > 0 ? ` ${counted(skipped, 'other file')} skipped.` : ''}`;

const startedText = ({ started, refused, reasons }: StartedDrafting) => `Drafting ${counted(started, 'document')}.${refused > 0 ? ` ${counted(refused, 'other document')} couldn't be drafted: ${reasons.join(' ')}` : ''}`;

export const {
	useDocumentsQuery,
	useDocumentReviewQuery,
	useAddDocumentsMutation,
	useDeleteDocumentMutation,
	useDraftDocumentMutation,
	useDraftAllDocumentsMutation,
	useAcceptDraftMutation,
	useRejectDraftMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		documents: build.query<ArchiveDocument[], number>({
			query: (archive) => ({ url: route('archives.documents.index', { archive }), failure: 'Failed to load documents' }),
			providesTags: ['Document'],
		}),
		/** A document and its drafts. The drafts are read after the document, so one that is done drafting comes with all of them. */
		documentReview: build.query<DocumentReview, DocumentOfArchive>({
			queryFn: async ({ archiveId, documentId }, _api, _options, request) => {
				const params = { archive: archiveId, document: documentId };
				const failure = 'Failed to load the document';
				const document = await request({ url: route('archives.documents.show', params), failure });
				if (document.error) return { error: document.error };
				const drafts = await request({ url: route('archives.documents.drafts.index', params), failure });
				if (drafts.error) return { error: drafts.error };

				return { data: { document: document.data as OpenDocument, drafts: drafts.data as EntryDraft[] } };
			},
			providesTags: ['Document'],
		}),
		/** Adds Markdown files, or compressed ones with them inside, to an archive. */
		addDocuments: build.mutation<AddedDocuments, NewDocuments>({
			query: (added) => ({ url: route('archives.documents.store', { archive: added.archiveId }), method: 'POST', body: documentsForm(added), success: addedText, failure: 'Failed to add the files' }),
			invalidatesTags: ['Document'],
		}),
		deleteDocument: build.mutation<unknown, DocumentOfArchive>({
			query: ({ archiveId, documentId }) => ({ url: route('archives.documents.destroy', { archive: archiveId, document: documentId }), method: 'DELETE', success: 'Document deleted', failure: 'Failed to delete document' }),
			invalidatesTags: ['Document'],
		}),
		draftDocument: build.mutation<unknown, DocumentOfArchive>({
			query: ({ archiveId, documentId }) => ({ url: route('archives.documents.drafts.store', { archive: archiveId, document: documentId }), method: 'POST', failure: 'Failed to draft the entries' }),
			invalidatesTags: ['Document'],
		}),
		/** Starts drafting the entries of every document of an archive not drafted yet. */
		draftAllDocuments: build.mutation<StartedDrafting, number>({
			query: (archive) => ({ url: route('archives.drafts.store', { archive }), method: 'POST', success: startedText, failure: 'Failed to draft the documents' }),
			invalidatesTags: ['Document'],
		}),
		acceptDraft: build.mutation<unknown, AcceptedDraft>({
			query: ({ archiveId, documentId, draftId, entry, replacedEntryId }) => ({
				url: route('archives.documents.drafts.accept', { archive: archiveId, document: documentId, draft: draftId }),
				method: 'POST',
				body: { ...entry, replacedEntryId },
				success: replacedEntryId === null ? 'Entry added' : 'Entry replaced',
				failure: 'Failed to accept the draft',
			}),
			invalidatesTags: ['Document', 'Archive'],
		}),
		rejectDraft: build.mutation<unknown, DocumentOfArchive & { draftId: number }>({
			query: ({ archiveId, documentId, draftId }) => ({ url: route('archives.documents.drafts.destroy', { archive: archiveId, document: documentId, draft: draftId }), method: 'DELETE', success: 'Draft rejected', failure: 'Failed to reject the draft' }),
			invalidatesTags: ['Document'],
		}),
	}),
});
