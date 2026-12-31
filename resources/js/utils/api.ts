interface RequestOptions {
	method?: string;
	body?: string;
}

interface ErrorBody {
	message?: string;
	errors?: FieldErrors;
	retryIn?: number | null;
}

/** What `ensureOk` throws: the response's `status`, its `errors` by field when validation failed, and the seconds to wait before asking again when the server says so. */
export interface RequestError extends Error {
	status: number;
	errors: FieldErrors | null;
	retryIn: number | null;
}

/** The messages of a failed validation, by the field each is about. */
export type FieldErrors = Record<string, string[]>;

/** A request to the server. It reads unless `method` says otherwise, and a `FormData` body is sent as a form. */
export interface ServerRequest {
	url: string;
	method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	body?: unknown;
}

type FormValue = string | number | boolean | Blob | null | undefined;

function request(url: string, options: RequestOptions = {}): Promise<Response> {
	return fetch(url, {
		credentials: 'include',
		redirect: 'manual',
		headers: {
			'Content-Type': 'application/json',
			'Accept': 'application/json',
		},
		...options,
	});
}

function requestWithForm(url: string, method: string, formData: FormData): Promise<Response> {
	return fetch(url, {
		method,
		credentials: 'include',
		headers: { 'Accept': 'application/json' },
		body: formData,
	});
}

export function sendRequest({ url, method = 'GET', body }: ServerRequest): Promise<Response> {
	return body instanceof FormData ? requestWithForm(url, method, body) : request(url, { method, body: JSON.stringify(body) });
}

export const api = {
	get: (url: string): Promise<Response> => request(url),
	post: (url: string, data?: unknown): Promise<Response> => request(url, { method: 'POST', body: JSON.stringify(data) }),
	postForm: (url: string, formData: FormData): Promise<Response> => requestWithForm(url, 'POST', formData),

	getCsrfCookie: (): Promise<Response> => fetch('/sanctum/csrf-cookie', { credentials: 'include' }),
	login: (email: string, password: string): Promise<Response> => request('/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
	logout: (): Promise<Response> => request('/logout', { method: 'POST' }),
};

/** Every validation message from a Laravel error body, so each failing field or line is named. */
function validationMessages(errorBody: ErrorBody | null): string | undefined {
	const messages = Object.values(errorBody?.errors ?? {}).flat();

	return messages.length > 0 ? messages.join(' ') : errorBody?.message;
}

/** Throws the server's reason for a failed response, as a `RequestError`. */
export async function ensureOk(response: Response): Promise<void> {
	if (response.ok) return;

	const body = await response.json().catch(() => null) as ErrorBody | null;
	const error: RequestError = Object.assign(new Error(validationMessages(body)), { status: response.status, errors: body?.errors ?? null, retryIn: body?.retryIn ?? null });
	throw error;
}

/** The status of the response behind an error, whether it was thrown or an endpoint answered with it, or null for an error of another kind. */
export function errorStatus(error: unknown): number | null {
	return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' ? error.status : null;
}

const isRequestError = (error: unknown): error is RequestError => error instanceof Error && 'status' in error && 'errors' in error;

/** The messages by field behind a failed validation, or null for an error of another kind. */
export function errorFields(error: unknown): FieldErrors | null {
	return isRequestError(error) ? error.errors : null;
}

/** How many seconds the server asks to wait before the request is sent again, or null when it doesn't say. */
export function errorRetryIn(error: unknown): number | null {
	return isRequestError(error) ? error.retryIn : null;
}

/** The body of a successful response, or an empty object when it has none. A failed one throws as ensureOk does. */
export async function readJson<Body>(response: Response): Promise<Body> {
	await ensureOk(response);

	return (response.status === 204 ? {} : await response.json()) as Body;
}

/** A form body with the given fields, for sending files; a field without a value is left out. */
export function toFormData(fields: Record<string, FormValue>): FormData {
	const formData = new FormData();
	Object.entries(fields).forEach(([name, value]) => {
		if (value === null || value === undefined) return;
		formData.append(name, value instanceof Blob ? value : String(value));
	});

	return formData;
}
