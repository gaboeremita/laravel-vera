import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';

const MIN_QUERY_LENGTH = 2;
const SEARCH_DELAY_MS = 400;
const SEARCHED_FIELDS = ['title', 'content', 'keywords', 'tags'];

/**
 * The entries of an archive that match what the user typed: the ones holding
 * those words, at once, and the ones with a similar meaning, once the server
 * has ranked them. Entries that match both ways come first.
 */
export default function useArchiveSearch(archiveId, entries, query) {
	const words = query.trim().toLowerCase();
	const isLongEnough = words.length >= MIN_QUERY_LENGTH;
	const [rankedIds, setRankedIds] = useState([]);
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
		if (!isLongEnough) return undefined;

		let isCurrent = true;
		const timer = setTimeout(async () => {
			setIsSearching(true);
			try {
				const { results } = await readJson(await api.get(route('archives.search', { archive: archiveId, q: query })));
				if (isCurrent) setRankedIds(results.map(({ id }) => id));
			} catch (error) {
				console.error('[useArchiveSearch] could not search by meaning', error);
				if (isCurrent) setRankedIds([]);
			} finally {
				if (isCurrent) setIsSearching(false);
			}
		}, SEARCH_DELAY_MS);

		return () => {
			isCurrent = false;
			clearTimeout(timer);
		};
	}, [query, archiveId, isLongEnough]);

	if (!words) return { matches: entries, isSemanticMatch: () => false, isSearching };

	const hasWords = (entry) => SEARCHED_FIELDS.some((field) => entry[field].toLowerCase().includes(words));
	const ranked = entries.filter(({ id }) => rankedIds.includes(id)).sort((a, b) => rankedIds.indexOf(a.id) - rankedIds.indexOf(b.id));
	const isSemanticMatch = (entry) => ranked.includes(entry) && !hasWords(entry);

	return {
		matches: [...ranked.filter(hasWords), ...entries.filter((entry) => hasWords(entry) && !ranked.includes(entry)), ...ranked.filter(isSemanticMatch)],
		isSemanticMatch,
		isSearching,
	};
}
