import { useEffect } from 'react';

const RELOAD_INTERVAL_MS = 4000;

/** Calls `reload` every few seconds while something is being done in the background. */
export default function useReloadWhile(isBusy: boolean, reload: () => unknown): void {
	useEffect(() => {
		if (!isBusy) return undefined;

		const timer = setInterval(() => void reload(), RELOAD_INTERVAL_MS);
		return () => clearInterval(timer);
	}, [isBusy, reload]);
}
