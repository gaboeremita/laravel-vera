import { useSettingsQuery, useUpdateSettingsMutation } from '../store/settings.ts';
import type { ProviderType } from './useProviders.ts';

interface ActiveModel {
	id: number | null;
	voice: string | null;
}

interface ActiveModelChoice {
	activeModel: ActiveModel;
	isLoading: boolean;
	selectModel: (id: number) => Promise<unknown>;
	selectVoice: (id: number, voice: string | null) => Promise<unknown>;
	deselectModel: () => Promise<unknown>;
}

/** The model of one provider type an assistant uses, with its voice for the types that have one. */
export default function useActiveModel({ modelSetting, voiceSetting }: ProviderType, assistantId: number): ActiveModelChoice {
	const { currentData: settings, isLoading } = useSettingsQuery(assistantId);
	const [updateSettings] = useUpdateSettingsMutation();

	const save = (id: number | null, voice: string | null, success: string) => updateSettings({
		assistantId,
		changes: { [modelSetting]: id, ...(voiceSetting && { [voiceSetting]: voice }) },
		messages: { success, failure: 'Failed to change the active model' },
	});

	return {
		activeModel: { id: settings?.[modelSetting] ?? null, voice: (voiceSetting && settings?.[voiceSetting]) ?? null },
		isLoading,
		selectModel: (id) => save(id, null, 'Model selected'),
		selectVoice: (id, voice) => save(id, voice, 'Voice selected'),
		deselectModel: () => save(null, null, 'Model deselected'),
	};
}
