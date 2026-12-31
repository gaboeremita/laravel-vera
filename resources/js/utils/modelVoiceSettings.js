const SETTING_KEYS = {
	aiModelId: 'ai_model_id',
	subagentsModelId: 'subagents_model_id',
	reviewerModelId: 'reviewer_model_id',
	imageGenModelId: 'image_gen_model_id',
	ttsModelId: 'tts_model_id',
	ttsVoice: 'tts_voice',
};

/**
 * The model and voice choices in an assistant's settings, as ModelVoiceFields shows them.
 */
export function toModelVoice(settings) {
	return Object.fromEntries(Object.entries(SETTING_KEYS).map(([field, key]) => [field, settings[key] ?? null]));
}

/**
 * The settings to save for the given ModelVoiceFields choices.
 */
export function modelVoiceSettings(changes) {
	return Object.fromEntries(Object.entries(changes).map(([field, value]) => [SETTING_KEYS[field], value]));
}
