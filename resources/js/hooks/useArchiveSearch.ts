import { skipToken } from '@reduxjs/toolkit/query/react';
import { useEffect, useState } from 'react';
import { useArchiveSearchQuery } from '../store/archives.ts';
import type { EntryRow } from '../utils/archiveEntries.ts';

interface ArchiveSearch {
	matches: EntryRow[];
	isSemanticMatch: (entry: EntryRow) => boolean;
	isSearching: boolean;
}

const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY_MS = 400;
const SEARCHED_FIELDS = ['title', 'content', 'keywords', 'tags'] as const;
const NONE_RANKED: number[] = [];

const isLongEnough = (query: string) => query.trim().length >= MIN_QUERY_LENGTH;

/**
 * The entries of an archive that match what the user typed: the ones holding
 * those words, at once, and the ones with a similar meaning, once the server
 * has ranked them. Entries that match both ways come first. An archive that
 * isn't saved yet, without an id, is searched by its words only.
 */
export default function useArchiveSearch(archiveId: number | null, entries: EntryRow[], query: string): ArchiveSearch {
	const words = query.trim().toLowerCase();
	const [askedQuery, setAskedQuery] = useState('');
	const isRanked = archiveId !== null && isLongEnough(query);
	const { data = NONE_RANKED, isFetching, isError } = useArchiveSearchQuery(isRanked && isLongEnough(askedQuery) ? { archiveId, query: askedQuery } : skipToken);
	const rankedIds = isRanked && !isError ? data : NONE_RANKED;
	const isSearching = isRanked && isFetching;

	useEffect(() => {
		const timer = setTimeout(() => setAskedQuery(query), SEARCH_DELAY_MS);
		return () => clearTimeout(timer);
	}, [query]);

	if (!words) return { matches: entries, isSemanticMatch: () => false, isSearching };

	const hasWords = (entry: EntryRow) => SEARCHED_FIELDS.some((field) => entry[field].toLowerCase().includes(words));
	const rankOf = ({ id }: EntryRow) => (id === undefined ? -1 : rankedIds.indexOf(id));
	const ranked = entries.filter((entry) => rankOf(entry) !== -1).sort((a, b) => rankOf(a) - rankOf(b));
	const isSemanticMatch = (entry: EntryRow) => ranked.includes(entry) && !hasWords(entry);

	return {
		matches: [...ranked.filter(hasWords), ...entries.filter((entry) => hasWords(entry) && !ranked.includes(entry)), ...ranked.filter(isSemanticMatch)],
		isSemanticMatch,
		isSearching,
	};
}
