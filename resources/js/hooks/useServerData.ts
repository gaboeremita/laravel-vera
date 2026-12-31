import { useCallback, useEffect, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { failureReason, reportChange } from '../utils/reportChange.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

interface ServerDataOptions<Data> {
	initial: Data;
	failure: string;
	version?: number;
}

interface ServerData<Data> {
	data: Data;
	setData: Dispatch<SetStateAction<Data>>;
	isLoading: boolean;
	reload: () => Promise<void | null>;
}

/**
 * What `load` gets from the server, and `initial` until it arrives. It loads
 * again when `load` or `version` changes, so a caller declares `load` outside
 * the component or wraps it in useCallback. A failure is shown to the user and
 * leaves what was there.
 */
export default function useServerData<Data>(load: () => Promise<Data>, { initial, failure, version = 0 }: ServerDataOptions<Data>): ServerData<Data> {
	const dispatch = useAppDispatch();
	const [data, setData] = useState(initial);
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		let isCurrent = true;
		const loadData = async () => {
			try {
				const loaded = await load();
				if (isCurrent) setData(loaded);
			} catch (error) {
				if (isCurrent) dispatch(toastShown(failureReason(error, failure), 'error'));
			} finally {
				if (isCurrent) setIsLoading(false);
			}
		};
		void loadData();
		return () => { isCurrent = false; };
	}, [load, failure, dispatch, version]);

	const reload = useCallback(() => dispatch(reportChange({ failure }, async () => { setData(await load()); })), [load, failure, dispatch]);

	return { data, setData, isLoading, reload };
}
