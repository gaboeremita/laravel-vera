import type { AddToast } from '../hooks/useToast.ts';

interface ChangeMessages {
	success?: string | null;
	failure: string;
	setIsBusy?: ((isBusy: boolean) => void) | null;
}

/** The reason an error gives, or `failure` when it gives none. */
export function failureReason(error: unknown, failure: string): string {
	return (error instanceof Error && error.message) || failure;
}

/**
 * Runs a change the user asked for and tells them how it went, with the
 * server's reason when it was refused. `setIsBusy` is true while it runs.
 * Returns what `change` returned, or null when it failed.
 */
export async function reportChange<Result>(addToast: AddToast, { success = null, failure, setIsBusy = null }: ChangeMessages, change: () => Promise<Result>): Promise<Result | null> {
	setIsBusy?.(true);
	try {
		const result = await change();
		if (success) addToast(success, 'success');
		return result;
	} catch (error) {
		addToast(failureReason(error, failure), 'error');
		return null;
	} finally {
		setIsBusy?.(false);
	}
}
