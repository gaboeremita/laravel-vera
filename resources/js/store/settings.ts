import { route } from 'ziggy-js';
import { toFormData } from '../utils/api.ts';
import { brandingFields } from '../utils/branding.ts';
import type { BrandingForm, SavedSettings } from '../utils/branding.ts';
import type { ModelVoiceSettings } from '../utils/modelVoiceSettings.ts';
import type { RequestMessages } from './requestServer.ts';
import { serverApi } from './serverApi.ts';

/** What an assistant answers a voice message on Discord with. */
export type VoiceResponseMode = 'both' | 'voiceOnly' | 'textOnly';

/** The settings that are saved one by one, as soon as the user changes them. */
interface SingleSettings extends Required<ModelVoiceSettings> {
	video_gen_model_id: number | null;
	discordVoiceResponseMode: VoiceResponseMode;
}

/** An assistant's settings. `branding` is about the company it works for. */
export interface Settings extends SingleSettings, SavedSettings {
	selected_theme: string;
	available_themes: string[];
}

interface SettingsUpdate {
	assistantId: number;
	changes: Partial<SingleSettings>;
	messages?: RequestMessages;
}

/** Branding to save, together with the other settings of its form. */
interface BrandingUpdate {
	assistantId: number;
	form: BrandingForm;
	theme?: string;
	streaming?: SavedSettings['streaming'];
	messages?: RequestMessages;
}

const settingsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		settings: build.query<Settings, number>({
			query: (assistant) => ({ url: route('settings.show', { assistant }), failure: 'Failed to load the settings' }),
			providesTags: ['Settings'],
		}),
		/** The change shows at once, and is taken back when the server refuses it. */
		updateSettings: build.mutation<unknown, SettingsUpdate>({
			query: ({ assistantId, changes, messages }) => ({ url: route('settings.update', { assistant: assistantId }), method: 'PUT', body: changes, ...messages }),
			onQueryStarted: async ({ assistantId, changes }, { dispatch, queryFulfilled }) => {
				const shown = dispatch(settingsApi.util.updateQueryData('settings', assistantId, (settings) => { Object.assign(settings, changes); }));
				await queryFulfilled.catch(shown.undo);
			},
		}),
		saveBranding: build.mutation<SavedSettings, BrandingUpdate>({
			query: ({ assistantId, form, theme, streaming, messages }) => ({
				url: route('settings.update', { assistant: assistantId }),
				method: 'POST',
				body: toFormData({
					_method: 'PUT',
					theme,
					...(streaming && { 'streaming[thinking]': Number(streaming.thinking), 'streaming[replies]': Number(streaming.replies) }),
					...brandingFields(form),
				}),
				...messages,
			}),
			onQueryStarted: async ({ assistantId, theme }, { dispatch, queryFulfilled }) => {
				const show = ({ branding, streaming }: SavedSettings) => dispatch(settingsApi.util.updateQueryData('settings', assistantId, (settings) => {
					Object.assign(settings, { branding, streaming, ...(theme && { selected_theme: theme }) });
				}));
				await queryFulfilled.then(({ data }) => show(data), () => undefined);
			},
		}),
	}),
});

export const { useSettingsQuery, useUpdateSettingsMutation, useSaveBrandingMutation } = settingsApi;
