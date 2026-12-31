/** An archive in a list, with what the list tells about it. */
export interface ArchiveSummary {
	id: number;
	name: string;
	description: string | null;
	entryCount: number;
	documentCount: number;
	assistantNames: string[];
}

export type DraftingStatus = 'drafting' | 'drafted' | 'failed';

/** A Markdown file of an archive. `draftingStatus` is null until its entries are drafted. */
export interface ArchiveDocument {
	id: number;
	name: string;
	size: number;
	updatedAt: string;
	draftingStatus: DraftingStatus | null;
	draftCount: number;
}

/** An entry drafted from a document. `unsupported` are the names and numbers in it that its source doesn't have. */
export interface EntryDraft {
	id: number;
	title: string;
	content: string;
	keywords: string[] | null;
	tags: string[];
	excerpt: string;
	excerptFound: boolean;
	unsupported: string[];
	closestEntry: { id: number; title: string; content: string } | null;
}
