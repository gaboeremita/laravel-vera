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

/** The body of a successful response. A failed one throws the server's reason. */
export async function readJson(response) {
    if (!response.ok) throw new Error(validationMessages(await response.json().catch(() => null)));

    return response.json();
}
