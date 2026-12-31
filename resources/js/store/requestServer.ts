import type { SerializedError } from '@reduxjs/toolkit';
import type { BaseQueryFn } from '@reduxjs/toolkit/query/react';
import { errorFields, errorStatus, readJson, sendRequest } from '../utils/api.ts';
import { failureReason } from '../utils/reportChange.ts';
import { toastShown } from './toasts.ts';
import type { FieldErrors, ServerRequest } from '../utils/api.ts';

/** Why a request failed. `status` is null when the server never answered, and `message` is empty when it gave no reason. */
export interface ServerError {
	status: number | null;
	message: string;
	errors: FieldErrors | null;
}

/**
 * What a request tells the user. `success` may be a function of the answer.
 * `failure` is shown when the server gives no reason, or as a function it words
 * every failure itself. An outcome without a message shows no toast, and a
 * failure without one goes to the console.
 */
export interface RequestMessages {
	success?: string | ((answer: never) => string);
	failure?: string | ((error: ServerError) => string);
}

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
		const reason: ServerError = { status: errorStatus(error), message: failureReason(error, ''), errors: errorFields(error) };
		if (failure) dispatch(toastShown(typeof failure === 'string' ? reason.message || failure : failure(reason)));
		else console.error(`[requestServer] ${sent.method ?? 'GET'} ${sent.url} failed`, error);
		return { error: reason };
	}
};
