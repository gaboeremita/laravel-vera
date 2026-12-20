const splitList = (text) => text.split(',').map((part) => part.trim()).filter(Boolean);

/** What the user edits of an entry or a draft, with its lists as text. Tags are given by name. */
export const toEntryFields = ({ title, content, keywords, tags }) => ({ title, content, keywords: (keywords ?? []).join(', '), tags: tags.join(', ') });

/** The edited fields as the server takes them. */
export const toEntryPayload = ({ title, content, keywords, tags }) => ({ title, content, keywords: splitList(keywords), tags: splitList(tags) });

/** The entries of an archive as its editor holds them, all closed. */
export const toEntryRows = (entries) => entries.map((entry) => ({
	id: entry.id,
	uid: crypto.randomUUID(),
	...toEntryFields({ ...entry, tags: (entry.tags ?? []).map((tag) => tag.name) }),
	collapsed: true,
}));
