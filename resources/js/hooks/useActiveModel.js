import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import useServerData from './useServerData.js';

const NO_MODEL = { id: null, voice: null };

/**
 * The model of one provider type an assistant uses, with its voice for the
 * types that have one.
 *
 * @param {object} type - one of PROVIDER_TYPES
 */
export default function useActiveModel(type, assistantId, addToast) {
	const load = useCallback(async () => {
		const settings = await readJson(await api.get(route('settings.show', { assistant: assistantId })));
		return { id: settings[type.modelSetting] ?? null, voice: settings[type.voiceSetting] ?? null };
	}, [type, assistantId]);
	const { data: activeModel, setData: setActiveModel, isLoading } = useServerData(load, { initial: NO_MODEL, failure: 'Failed to load the active model', addToast });

	const save = (id, voice, success) => reportChange(addToast, { success, failure: 'Failed to change the active model' }, async () => {
		const settings = { [type.modelSetting]: id };
		if (type.voiceSetting) settings[type.voiceSetting] = voice;
		await ensureOk(await api.put(route('settings.update', { assistant: assistantId }), settings));
		setActiveModel({ id, voice });
	});

	return {
		activeModel,
		isLoading,
		selectModel: (id) => save(id, null, 'Model selected'),
		selectVoice: (id, voice) => save(id, voice, 'Voice selected'),
		deselectModel: () => save(null, null, 'Model deselected'),
	};
}
