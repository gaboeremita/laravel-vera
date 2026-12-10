const API_BASE = "";

async function request(url, options = {}) {
    return await fetch(`${API_BASE}${url}`, {
        credentials: 'include',
        redirect: 'manual',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            ...options.headers,
        },
        ...options,
    });
}

export const api = {
    get: (url) => request(url),
    post: (url, data) =>
        request(url, {
            method: "POST",
            body: JSON.stringify(data),
        }),
    delete: (url) =>
        request(url, {
            method: "DELETE",
        }),

    // Auth-specific calls
    getCsrfCookie: () =>
        fetch("/sanctum/csrf-cookie", {
            credentials: "include",
        }),
    login: (email, password) =>
        request("/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
        }),
    logout: () =>
        request("/logout", {
            method: "POST",
        }),
    patch: (url, data) =>
        request(url, {
            method: "PATCH",
            body: JSON.stringify(data),
        }),
    put: (url, data) =>
        request(url, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),
    postForm: (url, formData) =>
        fetch(url, {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Accept': 'application/json',
            },
            body: formData,
        }),
    patchForm: (url, formData) =>
        fetch(url, {
            method: 'PATCH',
            credentials: 'include',
            headers: {
                Accept: 'application/json',
            },
            body: formData,
        }),
};

/** Every validation message from a Laravel error body, so each failing field or line is named. */
export function validationMessages(errorBody) {
    const messages = Object.values(errorBody?.errors ?? {}).flat();

    return messages.length > 0 ? messages.join(' ') : errorBody?.message;
}

/** Throws the server's reason for a failed response. The error carries the response's `status`, and its `errors` by field when validation failed. */
export async function ensureOk(response) {
    if (response.ok) return;

    const body = await response.json().catch(() => null);
    throw Object.assign(new Error(validationMessages(body)), { status: response.status, errors: body?.errors ?? null });
}

/** The body of a successful response, or an empty object when it has none. A failed one throws as ensureOk does. */
export async function readJson(response) {
    await ensureOk(response);

    return response.status === 204 ? {} : response.json();
}

/** A form body with the given fields, for sending files; a field without a value is left out. */
export function toFormData(fields) {
    const formData = new FormData();
    Object.entries(fields).forEach(([name, value]) => {
        if (value !== null && value !== undefined) formData.append(name, value);
    });

    return formData;
}
