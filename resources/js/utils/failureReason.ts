/** The reason an error gives, or `failure` when it gives none. */
export function failureReason(error: unknown, failure: string): string {
	const hasMessage = typeof error === 'object' && error !== null && 'message' in error;

	return (hasMessage && typeof error.message === 'string' && error.message) || failure;
}
