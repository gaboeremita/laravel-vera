import { useCallback, useRef } from 'react';

/**
 * A function that gets what `load` gets and keeps it under `key`, so content
 * that closes and opens again doesn't ask the server again. A failed load isn't
 * kept.
 */
export default function useLoadCache() {
	const loads = useRef(new Map());

	return useCallback((key, load) => {
		const kept = loads.current;
		if (!kept.has(key)) {
			kept.set(key, load().catch((error) => {
				kept.delete(key);
				throw error;
			}));
		}
		return kept.get(key);
	}, []);
}
