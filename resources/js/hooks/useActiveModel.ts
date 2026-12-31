import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.ts';
import { reportChange } from '../utils/reportChange.ts';
import type { ProviderType } from './useProviders.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

type ModelSettings = Partial<Record<ProviderType['modelSetting'], number | null> & Record<NonNullable<ProviderType['voiceSetting']>, string | null>>;

interface ActiveModel {
	id: number | null;
	voice: string | null;
}

interface ActiveModelChoice {
	activeModel: ActiveModel;
	isLoading: boolean;
	selectModel: (id: number) => Promise<void | null>;
	selectVoice: (id: number, voice: string | null) => Promise<void | null>;
	deselectModel: () => Promise<void | null>;
}

const NO_MODEL: ActiveModel = { id: null, voice: null };

/** The model of one provider type an assistant uses, with its voice for the types that have one. */
export default function useActiveModel(type: ProviderType, assistantId: number | string, addToast: AddToast): ActiveModelChoice {
	const load = useCallback(async () => {
		const settings = await readJson<ModelSettings>(await api.get(route('settings.show', { assistant: assistantId })));
		return { id: settings[type.modelSetting] ?? null, voice: (type.voiceSetting && settings[type.voiceSetting]) ?? null };
	}, [type, assistantId]);
	const { data: activeModel, setData: setActiveModel, isLoading } = useServerData(load, { initial: NO_MODEL, failure: 'Failed to load the active model', addToast });

	const save = (id: number | null, voice: string | null, success: string) => reportChange(addToast, { success, failure: 'Failed to change the active model' }, async () => {
		const settings: Record<string, number | string | null> = { [type.modelSetting]: id };
		if (type.voiceSetting) settings[type.voiceSetting] = voice;
		await ensureOk(await api.put(route('settings.update', { assistant: assistantId }), settings));
		setActiveModel({ id, voice });
	});

	return {
		activeModel,
		isLoading,
		selectModel: (id: number) => save(id, null, 'Model selected'),
		selectVoice: (id: number, voice: string | null) => save(id, voice, 'Voice selected'),
		deselectModel: () => save(null, null, 'Model deselected'),
	};
}
