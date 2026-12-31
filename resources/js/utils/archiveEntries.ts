export interface ArchiveEntry {
	id: number;
	title: string;
	content: string;
	keywords: string[] | null;
	tags?: { name: string }[];
}

export interface EntryFields {
	title: string;
	content: string;
	keywords: string;
	tags: string;
}

export interface EntryRow extends EntryFields {
	id?: number;
	uid: string;
	collapsed: boolean;
}

/** An entry as the server saves it. */
export interface EntryPayload {
	title: string;
	content: string;
	keywords: string[];
	tags: string[];
}

const splitList = (text: string) => text.split(',').map((part) => part.trim()).filter(Boolean);

/** What the user edits of an entry or a draft, with its lists as text. Tags are given by name. */
export const toEntryFields = ({ title, content, keywords, tags }: Omit<EntryPayload, 'keywords'> & { keywords: string[] | null }): EntryFields => ({ title, content, keywords: (keywords ?? []).join(', '), tags: tags.join(', ') });

/** The edited fields as the server takes them. */
export const toEntryPayload = ({ title, content, keywords, tags }: EntryFields): EntryPayload => ({ title, content, keywords: splitList(keywords), tags: splitList(tags) });

/** The entries of an archive as its editor holds them, all closed. */
export const toEntryRows = (entries: ArchiveEntry[]): EntryRow[] => entries.map((entry) => ({
	id: entry.id,
	uid: crypto.randomUUID(),
	...toEntryFields({ ...entry, tags: (entry.tags ?? []).map((tag) => tag.name) }),
	collapsed: true,
}));
