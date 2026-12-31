export interface ModelVoice {
	aiModelId: number | null;
	subagentsModelId: number | null;
	reviewerModelId: number | null;
	imageGenModelId: number | null;
	ttsModelId: number | null;
	ttsVoice: string | null;
}

const SETTING_KEYS = {
	aiModelId: 'ai_model_id',
	subagentsModelId: 'subagents_model_id',
	reviewerModelId: 'reviewer_model_id',
	imageGenModelId: 'image_gen_model_id',
	ttsModelId: 'tts_model_id',
	ttsVoice: 'tts_voice',
} as const satisfies Record<keyof ModelVoice, string>;

export type ModelVoiceSettings = {
	[Field in keyof ModelVoice as typeof SETTING_KEYS[Field]]?: ModelVoice[Field];
};

const fields = Object.keys(SETTING_KEYS) as (keyof ModelVoice)[];

export function toModelVoice(settings: ModelVoiceSettings): ModelVoice {
	return {
		aiModelId: settings.ai_model_id ?? null,
		subagentsModelId: settings.subagents_model_id ?? null,
		reviewerModelId: settings.reviewer_model_id ?? null,
		imageGenModelId: settings.image_gen_model_id ?? null,
		ttsModelId: settings.tts_model_id ?? null,
		ttsVoice: settings.tts_voice ?? null,
	};
}

export function modelVoiceSettings(changes: Partial<ModelVoice>): ModelVoiceSettings {
	return Object.fromEntries(fields.flatMap((field) => {
		const value = changes[field];
		return value === undefined ? [] : [[SETTING_KEYS[field], value]];
	}));
}
