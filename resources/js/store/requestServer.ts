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
 * What a request tells the user. `success` may be a function of the answer, and
 * `failure` is shown when the server gives no reason. An outcome without a
 * message shows no toast, and a failure without one goes to the console.
 */
export interface RequestMessages {
	success?: string | ((answer: never) => string);
	failure?: string;
}

/** Sends the request of an endpoint, a URL to read or a change with its method and body, and tells the user how it went. */
export const requestServer: BaseQueryFn<string | (ServerRequest & RequestMessages), unknown, ServerError> = async (request, { dispatch }) => {
	const { success, failure, ...sent }: ServerRequest & RequestMessages = typeof request === 'string' ? { url: request } : request;
	try {
		const data = await readJson(await sendRequest(sent));
		if (success) dispatch(toastShown(typeof success === 'string' ? success : (success as (answer: unknown) => string)(data), 'success'));
		return { data };
	} catch (error) {
		if (failure) dispatch(toastShown(failureReason(error, failure)));
		else console.error(`[requestServer] ${sent.method ?? 'GET'} ${sent.url} failed`, error);
		return { error: { status: errorStatus(error), message: failureReason(error, ''), errors: errorFields(error) } };
	}
};
