import type { SerializedError } from '@reduxjs/toolkit';
import type { BaseQueryFn } from '@reduxjs/toolkit/query/react';
import { errorFields, errorRetryIn, errorStatus, readJson, sendRequest } from '../utils/api.ts';
import { failureReason } from '../utils/failureReason.ts';
import { toastShown } from './toasts.ts';
import type { FieldErrors, ServerRequest } from '../utils/api.ts';

/** Why a request failed. `status` is null when the server never answered, `message` is empty when it gave no reason, and `retryIn` is how many seconds it asks to wait. */
export interface ServerError {
	status: number | null;
	message: string;
	errors: FieldErrors | null;
	retryIn: number | null;
}

/**
 * What a request tells the user. `success` may be a function of the answer.
 * `failure` is shown when the server gives no reason, or as a function it words
 * every failure itself, with null for one that needs no message. An outcome
 * without a message shows no toast, and a failure without one goes to the
 * console.
 */
export interface RequestMessages {
	success?: string | ((answer: never) => string);
	failure?: string | ((error: ServerError) => string | null);
}

/** Words a failure as what didn't work, with the server's reason in brackets after it. */
export const withReason = (what: string) => ({ message }: ServerError): string => `${what} (${message || 'unknown error'})`;

/** The messages of a failed validation by field, or none for a request that worked or failed for another reason. */
export function fieldErrors(error: ServerError | SerializedError | undefined): FieldErrors {
	return (error && 'errors' in error && error.errors) || {};
}

/** Sends the request of an endpoint, a URL to read or a change with its method and body, and tells the user how it went. */
export const requestServer: BaseQueryFn<string | (ServerRequest & RequestMessages), unknown, ServerError> = async (request, { dispatch }) => {
	const { success, failure, ...sent }: ServerRequest & RequestMessages = typeof request === 'string' ? { url: request } : request;
	try {
		const data = await readJson(await sendRequest(sent));
		if (success) dispatch(toastShown(typeof success === 'string' ? success : (success as (answer: unknown) => string)(data), 'success'));
		return { data };
	} catch (error) {
		const reason: ServerError = { status: errorStatus(error), message: failureReason(error, ''), errors: errorFields(error), retryIn: errorRetryIn(error) };
		if (!failure) console.error(`[requestServer] ${sent.method ?? 'GET'} ${sent.url} failed`, error);
		const words = typeof failure === 'function' ? failure(reason) : failure && (reason.message || failure);
		if (words) dispatch(toastShown(words));
		return { error: reason };
	}
};
