import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';

/**
 * The model of one provider type an assistant uses, with its voice for the
 * types that have one.
 *
 * @param {object} type - one of PROVIDER_TYPES
 */
export default function useActiveModel(type, assistantId, addToast) {
	const [activeModel, setActiveModel] = useState({ id: null, voice: null });
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		const load = async () => {
			try {
				const settings = await readJson(await api.get(route('settings.show', { assistant: assistantId })));
				setActiveModel({ id: settings[type.modelSetting] ?? null, voice: settings[type.voiceSetting] ?? null });
			} catch (error) {
				addToast(error.message || 'Failed to load the active model', 'error');
			} finally {
				setIsLoading(false);
			}
		};
		void load();
	}, [type, assistantId, addToast]);

	const save = async (id, voice, message) => {
		const settings = { [type.modelSetting]: id };
		if (type.voiceSetting) settings[type.voiceSetting] = voice;
		try {
			await readJson(await api.put(route('settings.update', { assistant: assistantId }), settings));
			setActiveModel({ id, voice });
			addToast(message, 'success');
		} catch (error) {
			addToast(error.message || 'Failed to change the active model', 'error');
		}
	};

	return {
		activeModel,
		isLoading,
		selectModel: (id) => save(id, null, 'Model selected'),
		selectVoice: (id, voice) => save(id, voice, 'Voice selected'),
		deselectModel: () => save(null, null, 'Model deselected'),
	};
}
