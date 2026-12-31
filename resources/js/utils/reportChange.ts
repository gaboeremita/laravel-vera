import type { Dispatch } from '@reduxjs/toolkit';
import { toastShown } from '../store/toasts.ts';

interface ChangeMessages {
	success?: string | null;
	failure: string;
	setIsBusy?: ((isBusy: boolean) => void) | null;
}

/** The reason an error gives, or `failure` when it gives none. */
export function failureReason(error: unknown, failure: string): string {
	const hasMessage = typeof error === 'object' && error !== null && 'message' in error;

	return (hasMessage && typeof error.message === 'string' && error.message) || failure;
}

/**
 * Dispatched, runs a change the user asked for and tells them how it went,
 * with the server's reason when it was refused. `setIsBusy` is true while it
 * runs. Gives what `change` returned, or null when it failed.
 */
export function reportChange<Result>({ success = null, failure, setIsBusy = null }: ChangeMessages, change: () => Promise<Result>): (dispatch: Dispatch) => Promise<Result | null> {
	return async (dispatch) => {
		setIsBusy?.(true);
		try {
			const result = await change();
			if (success) dispatch(toastShown(success, 'success'));
			return result;
		} catch (error) {
			dispatch(toastShown(failureReason(error, failure)));
			return null;
		} finally {
			setIsBusy?.(false);
		}
	};
}
