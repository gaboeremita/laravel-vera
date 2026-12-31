import { route } from 'ziggy-js';
import type { ArchiveSummary } from '../types/archives.ts';
import type { ArchiveEntry, EntryPayload } from '../utils/archiveEntries.ts';
import { serverApi } from './serverApi.ts';

/** An archive as the server sends it, with its entries. */
export interface Archive {
	id: number;
	name: string;
	description: string | null;
	entries: ArchiveEntry[];
	retrieval_limit: number | null;
	drafting_model_id: number | null;
}

/** An entry of the user's archives, as a picker shows it. */
export interface ArchiveEntryChoice {
	id: number;
	title: string;
	archiveName: string;
}

/** An archive as the server saves it. Entries with an id replace the saved ones. */
export interface ArchivePayload {
	name: string;
	description: string;
	retrievalLimit: number | null;
	entries: (EntryPayload & { id?: number })[];
	removedEntryIds: number[];
}

const MESSAGES = { success: 'Archive saved', failure: 'Failed to save archive' };

export const {
	useArchivesQuery,
	useArchiveQuery,
	useArchiveSearchQuery,
	useArchiveEntriesQuery,
	useCreateArchiveMutation,
	useUpdateArchiveMutation,
	useDeleteArchiveMutation,
	useSaveDraftingModelMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		archives: build.query<ArchiveSummary[], void>({
			query: () => ({ url: route('archives.index'), failure: 'Failed to load archives' }),
			providesTags: ['Archive'],
		}),
		archive: build.query<Archive, number>({
			query: (archive) => ({ url: route('archives.show', { archive }), failure: 'Failed to load archive' }),
			providesTags: ['Archive'],
		}),
		/** The ids of the entries closest to the query in meaning, the closest first. */
		archiveSearch: build.query<number[], { archiveId: number; query: string }>({
			query: ({ archiveId, query }) => route('archives.search', { archive: archiveId, q: query }),
			transformResponse: ({ results }: { results: { id: number }[] }) => results.map(({ id }) => id),
			providesTags: ['Archive'],
		}),
		/** Every entry of the user's archives, for a picker. */
		archiveEntries: build.query<ArchiveEntryChoice[], void>({
			queryFn: async (_none, _api, _options, request) => {
				const failure = 'Failed to load archive entries';
				const listed = await request({ url: route('archives.index'), failure });
				if (listed.error) return { error: listed.error };
				const opened = await Promise.all((listed.data as ArchiveSummary[]).map(async ({ id }) => request({ url: route('archives.show', { archive: id }), failure })));
				const refused = opened.find(({ error }) => error);
				if (refused?.error) return { error: refused.error };

				return { data: opened.flatMap(({ data }) => (data as Archive).entries.map(({ id, title }) => ({ id, title, archiveName: (data as Archive).name }))) };
			},
			providesTags: ['Archive'],
		}),
		createArchive: build.mutation<Archive, ArchivePayload>({
			query: (payload) => ({ url: route('archives.store'), method: 'POST', body: payload, ...MESSAGES }),
			invalidatesTags: ['Archive'],
		}),
		updateArchive: build.mutation<Archive, { archiveId: number; payload: ArchivePayload }>({
			query: ({ archiveId, payload }) => ({ url: route('archives.update', { archive: archiveId }), method: 'PUT', body: payload, ...MESSAGES }),
			invalidatesTags: ['Archive'],
		}),
		deleteArchive: build.mutation<unknown, number>({
			query: (archive) => ({ url: route('archives.destroy', { archive }), method: 'DELETE', success: 'Archive deleted', failure: 'Failed to delete archive' }),
			invalidatesTags: ['Archive', 'Assistant'],
		}),
		saveDraftingModel: build.mutation<unknown, { archiveId: number; draftingModelId: number | null; success?: string }>({
			query: ({ archiveId, draftingModelId, success }) => ({ url: route('archives.drafting-model.update', { archive: archiveId }), method: 'PUT', body: { draftingModelId }, success, failure: 'Failed to save the drafting model' }),
			invalidatesTags: ['Archive'],
		}),
	}),
});
