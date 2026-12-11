import { useCallback, useEffect, useState } from 'react';
import { reportChange } from '../utils/reportChange.js';

/**
 * What `load` gets from the server, and `initial` until it arrives. It loads
 * again when `load` or `version` changes, so a caller declares `load` outside
 * the component or wraps it in useCallback. A failure is shown to the user and
 * leaves what was there.
 */
export default function useServerData(load, { initial, failure, addToast, version = 0 }) {
	const [data, setData] = useState(initial);
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		let isCurrent = true;
		const loadData = async () => {
			try {
				const loaded = await load();
				if (isCurrent) setData(loaded);
			} catch (error) {
				if (isCurrent) addToast(error.message || failure, 'error');
			} finally {
				if (isCurrent) setIsLoading(false);
			}
		};
		void loadData();
		return () => { isCurrent = false; };
	}, [load, failure, addToast, version]);

	const reload = useCallback(() => reportChange(addToast, { failure }, async () => setData(await load())), [load, failure, addToast]);

	return { data, setData, isLoading, reload };
}
