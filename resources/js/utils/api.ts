interface RequestOptions {
	method?: string;
	body?: string;
}

interface ErrorBody {
	message?: string;
	errors?: FieldErrors;
}

/** What `ensureOk` throws: the response's `status`, and its `errors` by field when validation failed. */
export interface RequestError extends Error {
	status: number;
	errors: FieldErrors | null;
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
	put: (url: string, data?: unknown): Promise<Response> => request(url, { method: 'PUT', body: JSON.stringify(data) }),
	patch: (url: string, data?: unknown): Promise<Response> => request(url, { method: 'PATCH', body: JSON.stringify(data) }),
	delete: (url: string): Promise<Response> => request(url, { method: 'DELETE' }),
	postForm: (url: string, formData: FormData): Promise<Response> => requestWithForm(url, 'POST', formData),
	patchForm: (url: string, formData: FormData): Promise<Response> => requestWithForm(url, 'PATCH', formData),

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
	const error: RequestError = Object.assign(new Error(validationMessages(body)), { status: response.status, errors: body?.errors ?? null });
	throw error;
}

/** The status of the response behind an error, or null for an error of another kind. */
export function errorStatus(error: unknown): number | null {
	return error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : null;
}

/** The messages by field behind a failed validation, or null for an error of another kind. */
export function errorFields(error: unknown): FieldErrors | null {
	const isRequestError = (candidate: unknown): candidate is RequestError => candidate instanceof Error && 'status' in candidate && 'errors' in candidate;

	return isRequestError(error) ? error.errors : null;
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
