import { useCallback, useRef } from 'react';

export type LoadOnce = <Data>(key: string | number, load: () => Promise<Data>) => Promise<Data>;

/**
 * A function that gets what `load` gets and keeps it under `key`, so content
 * that closes and opens again doesn't ask the server again. A failed load isn't
 * kept.
 */
export default function useLoadCache(): LoadOnce {
	const loads = useRef(new Map<string | number, Promise<unknown>>());

	return useCallback(<Data>(key: string | number, load: () => Promise<Data>) => {
		const kept = loads.current;
		if (!kept.has(key)) {
			kept.set(key, load().catch((error: unknown) => {
				kept.delete(key);
				throw error;
			}));
		}
		return kept.get(key) as Promise<Data>;
	}, []);
}
