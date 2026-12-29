import { route } from 'ziggy-js';
import { api, readJson, toFormData } from './api.js';
import { previewUrlOf } from './imagePreview.js';

export const LOGO_TYPES = [
	{ type: 'logo', darkType: 'logoDark', label: 'Logo', hint: 'The symbol with the name.' },
	{ type: 'icon', darkType: 'iconDark', label: 'Icon', hint: 'Only the symbol.' },
	{ type: 'wordmark', darkType: 'wordmarkDark', label: 'Wordmark', hint: 'Only the name.' },
];

const HEADER_LOGO_TYPES = ['icon', 'logo', 'wordmark'];

const TEXT_FIELDS = ['name', 'mainColor', 'secondColor', 'thirdColor'];

/** Saved branding as a form edits it. `files` holds only the logos that changed: the new file, or an empty string for a removed one. */
export function toBrandingForm(saved = {}) {
	return {
		...Object.fromEntries(TEXT_FIELDS.map((field) => [field, saved[field] ?? ''])),
		logos: saved.logos ?? {},
		files: {},
	};
}

/** The form with another logo of the type, or without one when `file` is null. */
export function withLogo(form, type, file) {
	return {
		...form,
		logos: { ...form.logos, [type]: file && previewUrlOf(file) },
		files: { ...form.files, [type]: file ?? '' },
	};
}

export function hasBrandingChanges(form, saved = {}) {
	return Object.keys(form.files).length > 0 || TEXT_FIELDS.some((field) => form[field].trim() !== (saved[field] ?? ''));
}

export function brandingFields(form) {
	return {
		...Object.fromEntries(TEXT_FIELDS.map((field) => [`branding[${field}]`, form[field].trim()])),
		...Object.fromEntries(Object.entries(form.files).map(([type, file]) => [`branding[logos][${type}]`, file])),
	};
}

/** Saves the branding of an assistant together with the other settings given, and returns the saved settings. */
export async function saveBranding(assistantId, form, settings = {}) {
	const body = toFormData({ _method: 'PUT', ...settings, ...brandingFields(form) });

	return readJson(await api.postForm(route('settings.update', { assistant: assistantId }), body));
}

/** The logo a page header shows, or null without one. A type without a version for dark backgrounds shows its normal one on them. */
export function headerLogoUrl(logos, isDark) {
	return HEADER_LOGO_TYPES.map((type) => (isDark && logos[`${type}Dark`]) || logos[type]).find(Boolean) ?? null;
}
