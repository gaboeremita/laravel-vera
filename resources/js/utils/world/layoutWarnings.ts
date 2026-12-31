import type { Dispatch } from '@reduxjs/toolkit';
import { toastShown } from '../../store/toasts.ts';

/** A marker of an environment file the server couldn't read, and why. */
export interface LayoutWarning {
	node: string;
	reason: string;
}

export function reportLayoutWarnings(warnings: LayoutWarning[] | null | undefined): (dispatch: Dispatch) => void {
	return (dispatch) => {
		if (!warnings?.length) return;
		const details = warnings.map(({ node, reason }) => `${node}: ${reason}`).join('; ');
		dispatch(toastShown(`Some environment markers were skipped — ${details}`));
	};
}
