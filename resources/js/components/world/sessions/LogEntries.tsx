import type { ComponentType } from 'react';

interface LogEntriesProps<Entry> {
	entries: Entry[] | undefined;
	isLoading: boolean;
	emptyMessage: string;
	Row: ComponentType<{ entry: Entry }>;
}

/** The entries of a session's log, each one in a `Row`. */
export default function LogEntries<Entry extends { id: number }>({ entries, isLoading, emptyMessage, Row }: LogEntriesProps<Entry>) {
	if (isLoading) return <p className="text-fg-3 text-xs">Loading...</p>;
	if (!entries) return null;
	if (entries.length === 0) return <p className="text-fg-3 text-xs border border-dashed border-line-1 px-3 py-3">{emptyMessage}</p>;

	return <div className="space-y-2">{entries.map((entry) => <Row key={entry.id} entry={entry} />)}</div>;
}
