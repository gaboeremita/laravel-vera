import { route } from 'ziggy-js';
import { api, readJson, toFormData } from './api.ts';
import { previewUrlOf } from './imagePreview.ts';

type LogoShape = 'logo' | 'icon' | 'wordmark';

export type BrandLogo = LogoShape | `${LogoShape}Dark`;

type LogoUrls = Partial<Record<BrandLogo, string | null>>;

/** The company an assistant works for, as the server sends it. */
export interface Branding {
	name: string | null;
	mainColor: string | null;
	secondColor: string | null;
	thirdColor: string | null;
	logos: LogoUrls;
}

export interface BrandingForm {
	name: string;
	mainColor: string;
	secondColor: string;
	thirdColor: string;
	logos: LogoUrls;
	files: Partial<Record<BrandLogo, File | ''>>;
}

export interface SavedSettings {
	streaming: { thinking: boolean; replies: boolean };
	branding: Branding;
}

export const LOGO_TYPES: { type: LogoShape; darkType: BrandLogo; label: string; hint: string }[] = [
	{ type: 'logo', darkType: 'logoDark', label: 'Logo', hint: 'The symbol with the name.' },
	{ type: 'icon', darkType: 'iconDark', label: 'Icon', hint: 'Only the symbol.' },
	{ type: 'wordmark', darkType: 'wordmarkDark', label: 'Wordmark', hint: 'Only the name.' },
];

const HEADER_LOGO_TYPES: LogoShape[] = ['icon', 'logo', 'wordmark'];

const TEXT_FIELDS = ['name', 'mainColor', 'secondColor', 'thirdColor'] as const;

/** Saved branding as a form edits it. `files` holds only the logos that changed: the new file, or an empty string for a removed one. */
export function toBrandingForm(saved: Partial<Branding> = {}): BrandingForm {
	return {
		name: saved.name ?? '',
		mainColor: saved.mainColor ?? '',
		secondColor: saved.secondColor ?? '',
		thirdColor: saved.thirdColor ?? '',
		logos: saved.logos ?? {},
		files: {},
	};
}

/** The form with another logo of the type, or without one when `file` is null. */
export function withLogo(form: BrandingForm, type: BrandLogo, file: File | null): BrandingForm {
	return {
		...form,
		logos: { ...form.logos, [type]: file && previewUrlOf(file) },
		files: { ...form.files, [type]: file ?? '' },
	};
}

export function hasBrandingChanges(form: BrandingForm, saved: Partial<Branding> = {}): boolean {
	return Object.keys(form.files).length > 0 || TEXT_FIELDS.some((field) => form[field].trim() !== (saved[field] ?? ''));
}

export function brandingFields(form: BrandingForm): Record<string, string | File> {
	return {
		...Object.fromEntries(TEXT_FIELDS.map((field) => [`branding[${field}]`, form[field].trim()])),
		...Object.fromEntries(Object.entries(form.files).map(([type, file]) => [`branding[logos][${type}]`, file])),
	};
}

/** Saves the branding of an assistant together with the other settings given, and returns the saved settings. */
export async function saveBranding(assistantId: number | string, form: BrandingForm, settings: Record<string, string | number> = {}): Promise<SavedSettings> {
	const body = toFormData({ _method: 'PUT', ...settings, ...brandingFields(form) });

	return readJson(await api.postForm(route('settings.update', { assistant: assistantId }), body));
}

/** The logo a page header shows, or null without one. A type without a version for dark backgrounds shows its normal one on them. */
export function headerLogoUrl(logos: LogoUrls, isDark: boolean): string | null {
	return HEADER_LOGO_TYPES.map((type) => (isDark && logos[`${type}Dark` as const]) || logos[type]).find(Boolean) ?? null;
}
