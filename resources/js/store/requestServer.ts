import type { BaseQueryFn } from '@reduxjs/toolkit/query/react';
import { errorFields, errorStatus, readJson, sendRequest } from '../utils/api.ts';
import { failureReason } from '../utils/reportChange.ts';
import type { FieldErrors, ServerRequest } from '../utils/api.ts';

/** Why a request failed. `status` is null when the server never answered, and `message` is empty when it gave no reason. */
export interface ServerError {
	status: number | null;
	message: string;
	errors: FieldErrors | null;
}

/** Sends the request of an endpoint: a URL to read, or a change with its method and body. */
export const requestServer: BaseQueryFn<string | ServerRequest, unknown, ServerError> = async (request) => {
	try {
		return { data: await readJson(await sendRequest(typeof request === 'string' ? { url: request } : request)) };
	} catch (error) {
		return { error: { status: errorStatus(error), message: failureReason(error, ''), errors: errorFields(error) } };
	}
};
