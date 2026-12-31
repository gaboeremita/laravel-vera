import { useState } from 'react';
import { useAppDispatch } from '../store/hooks.ts';
import { useDeleteModelMutation, useDeleteProviderMutation, useSaveModelMutation, useSaveProviderMutation } from '../store/providers.ts';
import type { ModelFields, ProviderFields, ProviderRoute, SavedProvider } from '../store/providers.ts';
import { toastShown } from '../store/toasts.ts';
import { changed, formState } from '../utils/editableRecords.ts';
import type { Editable } from '../utils/editableRecords.ts';
import { savePayload } from '../utils/providerPayloads.ts';
import { failureReason } from '../utils/failureReason.ts';

export type EditedModel = Editable<ModelFields & { id?: number }>;

export type EditedProvider = Editable<ProviderFields & { id?: number; has_key?: boolean; models: EditedModel[] }>;

/** What differs between the types of AI provider when they are edited. */
export interface ProviderType {
	providerRoute: ProviderRoute;
	modelSetting: 'ai_model_id' | 'image_gen_model_id' | 'video_gen_model_id' | 'tts_model_id';
	voiceSetting?: 'tts_voice';
	newProvider: ProviderFields;
	newModel: ModelFields;
}

interface Providers {
	providers: EditedProvider[];
	addProvider: () => void;
	updateProvider: (provider: EditedProvider, changes: Partial<EditedProvider>) => void;
	saveProvider: (provider: EditedProvider) => Promise<void>;
	deleteProvider: (provider: EditedProvider) => Promise<void>;
	addModel: (provider: EditedProvider) => void;
	updateModel: (provider: EditedProvider, model: EditedModel, changes: Partial<EditedModel>) => void;
	saveModel: (provider: EditedProvider, model: EditedModel) => Promise<void>;
	deleteModel: (provider: EditedProvider, model: EditedModel) => Promise<void>;
}

/** The id of a provider with models, which can only be added once it is saved. */
const savedIdOf = ({ id }: EditedProvider) => id as number;

const toEditedProviders = (saved: SavedProvider[]): EditedProvider[] => saved.map((provider) => formState({
	...provider,
	api_key: '',
	models: provider.models.map((model) => formState(model, true)),
}, true));

/** The user's providers of one type and their models, as the provider page edits them. */
export default function useProviders({ providerRoute, newProvider, newModel }: ProviderType, saved: SavedProvider[]): Providers {
	const dispatch = useAppDispatch();
	const [providers, setProviders] = useState(() => toEditedProviders(saved));
	const [sendProvider] = useSaveProviderMutation();
	const [destroyProvider] = useDeleteProviderMutation();
	const [sendModel] = useSaveModelMutation();
	const [destroyModel] = useDeleteModelMutation();

	const updateProvider = (provider: EditedProvider, changes: Partial<EditedProvider>) => setProviders((current) => changed(current, provider.uid, changes));

	const updateModels = (provider: EditedProvider, change: (models: EditedModel[]) => EditedModel[]) => setProviders((current) =>
		current.map((entry) => (entry.uid === provider.uid ? { ...entry, models: change(entry.models) } : entry))
	);

	const updateModel = (provider: EditedProvider, model: EditedModel, changes: Partial<EditedModel>) => updateModels(provider, (models) => changed(models, model.uid, changes));

	const addProvider = () => setProviders((current) => [...current, formState({ ...newProvider, models: [] }, false)]);

	const addModel = (provider: EditedProvider) => updateModels(provider, (models) => [...models, formState(newModel, false)]);

	/** The fields to send, or null after telling the user which one holds invalid JSON. */
	const payloadOf = (record: EditedProvider | EditedModel, fields: object, failure: string) => {
		try {
			return savePayload({ ...record }, Object.keys(fields));
		} catch (error) {
			dispatch(toastShown(failureReason(error, failure)));
			return null;
		}
	};

	const saveProvider = async (provider: EditedProvider) => {
		const payload = payloadOf(provider, newProvider, 'Failed to save provider');
		if (!payload) return;
		updateProvider(provider, { saving: true });
		const { data } = await sendProvider({ providerRoute, id: provider.id, payload });
		updateProvider(provider, { ...(data && { id: data.id, has_key: data.has_key, api_key: '' }), saving: false });
	};

	const saveModel = async (provider: EditedProvider, model: EditedModel) => {
		const payload = payloadOf(model, newModel, 'Failed to save model');
		if (!payload) return;
		updateModel(provider, model, { saving: true });
		const { data } = await sendModel({ providerRoute, providerId: savedIdOf(provider), id: model.id, payload });
		updateModel(provider, model, { ...(data && { id: data.id }), saving: false });
	};

	const deleteProvider = async (provider: EditedProvider) => {
		if (provider.id && (await destroyProvider({ providerRoute, id: provider.id })).error) return;
		setProviders((current) => current.filter((entry) => entry.uid !== provider.uid));
	};

	const deleteModel = async (provider: EditedProvider, model: EditedModel) => {
		if (model.id && (await destroyModel({ providerRoute, providerId: savedIdOf(provider), id: model.id })).error) return;
		updateModels(provider, (models) => models.filter((entry) => entry.uid !== model.uid));
	};

	return { providers, addProvider, updateProvider, saveProvider, deleteProvider, addModel, updateModel, saveModel, deleteModel };
}
