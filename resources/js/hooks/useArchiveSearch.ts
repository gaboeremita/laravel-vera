import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import type { EntryRow } from '../utils/archiveEntries.ts';

interface ArchiveSearch {
	matches: EntryRow[];
	isSemanticMatch: (entry: EntryRow) => boolean;
	isSearching: boolean;
}

const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY_MS = 400;
const SEARCHED_FIELDS = ['title', 'content', 'keywords', 'tags'] as const;

/**
 * The entries of an archive that match what the user typed: the ones holding
 * those words, at once, and the ones with a similar meaning, once the server
 * has ranked them. Entries that match both ways come first. An archive that
 * isn't saved yet, without an id, is searched by its words only.
 */
export default function useArchiveSearch(archiveId: number | string | null, entries: EntryRow[], query: string): ArchiveSearch {
	const words = query.trim().toLowerCase();
	const isLongEnough = words.length >= MIN_QUERY_LENGTH;
	const [rankedIds, setRankedIds] = useState<number[]>([]);
	const [isSearching, setIsSearching] = useState(false);

	const [wasLongEnough, setWasLongEnough] = useState(isLongEnough);
	if (isLongEnough !== wasLongEnough) {
		setWasLongEnough(isLongEnough);
		if (!isLongEnough) {
			setRankedIds([]);
			setIsSearching(false);
		}
	}

	useEffect(() => {
		if (!isLongEnough || archiveId === null) return undefined;

		let isCurrent = true;
		const search = async () => {
			setIsSearching(true);
			try {
				const { results } = await readJson<{ results: { id: number }[] }>(await api.get(route('archives.search', { archive: archiveId, q: query })));
				if (isCurrent) setRankedIds(results.map(({ id }) => id));
			} catch (error) {
				console.error('[useArchiveSearch] could not search by meaning', error);
				if (isCurrent) setRankedIds([]);
			} finally {
				if (isCurrent) setIsSearching(false);
			}
		};
		const timer = setTimeout(() => void search(), SEARCH_DELAY_MS);

		return () => {
			isCurrent = false;
			clearTimeout(timer);
		};
	}, [query, archiveId, isLongEnough]);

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
