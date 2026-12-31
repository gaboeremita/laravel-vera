import assert from 'node:assert/strict';
import { test } from 'node:test';
import { modelVoiceSettings, toModelVoice } from '../../resources/js/utils/modelVoiceSettings.ts';

test('reads the model and voice choices from the settings, with null for the ones never made', () => {
	assert.deepEqual(toModelVoice(Object.assign({ ai_model_id: 3, tts_voice: 'ember' }, { theme: 'amber' })), {
		aiModelId: 3,
		subagentsModelId: null,
		reviewerModelId: null,
		imageGenModelId: null,
		ttsModelId: null,
		ttsVoice: 'ember',
	});
});

test('saves only the choices that changed, including one that was cleared', () => {
	assert.deepEqual(modelVoiceSettings({ ttsModelId: 5, ttsVoice: null }), { tts_model_id: 5, tts_voice: null });
});
