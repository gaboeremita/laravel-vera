import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import { changed, formState } from '../utils/editableRecords.ts';
import type { Editable } from '../utils/editableRecords.ts';
import type { PromptSections } from '../utils/promptTree.ts';
import { savePayload } from '../utils/providerPayloads.ts';
import type { EditedSchemaField } from '../utils/providerPayloads.ts';
import { failureReason } from '../utils/reportChange.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

/** The fields of a provider. Voice providers have instructions, and the other types a config schema. */
export interface ProviderFields {
	name: string;
	url: string;
	api_key: string;
	format: string;
	prompt?: string | PromptSections | null;
	config_schema?: EditedSchemaField[] | null;
	instructions?: string | null;
}

/** The fields of a model. Which ones it has depends on the type of its provider. JSON and voices are text while they are edited. */
export interface ModelFields {
	name: string;
	endpoint: string | null;
	thinking_key?: string | null;
	supports_tools?: boolean;
	cache_marks?: boolean;
	conversation_key_field?: string | null;
	context_size?: number | null;
	prompt?: string | PromptSections | null;
	config?: object | string | null;
	additional_config?: object | string | null;
	voices?: string[] | string;
}

interface SavedModel extends ModelFields {
	id: number;
}

/** A provider as the server sends it, without its API key. */
export interface SavedProvider extends Omit<ProviderFields, 'api_key'> {
	id: number;
	has_key: boolean;
	models: SavedModel[];
}

export type EditedModel = Editable<ModelFields & { id?: number }>;

export type EditedProvider = Editable<ProviderFields & { id?: number; has_key?: boolean; models: EditedModel[] }>;

/** What differs between the types of AI provider when they are loaded and saved. */
export interface ProviderType {
	providersName: string;
	providerRoute: 'ai-providers' | 'image-gen-providers' | 'video-gen-providers' | 'voice-providers';
	modelRoute: 'ai-models' | 'image-gen-models' | 'video-gen-models' | 'voice-models';
	modelSetting: 'ai_model_id' | 'image_gen_model_id' | 'video_gen_model_id' | 'tts_model_id';
	voiceSetting?: 'tts_voice';
	newProvider: ProviderFields;
	newModel: ModelFields;
}

interface Providers {
	providers: EditedProvider[];
	isLoading: boolean;
	addProvider: () => void;
	updateProvider: (provider: EditedProvider, changes: Partial<EditedProvider>) => void;
	saveProvider: (provider: EditedProvider) => Promise<void>;
	deleteProvider: (provider: EditedProvider) => Promise<void>;
	addModel: (provider: EditedProvider) => void;
	updateModel: (provider: EditedProvider, model: EditedModel, changes: Partial<EditedModel>) => void;
	saveModel: (provider: EditedProvider, model: EditedModel) => Promise<void>;
	deleteModel: (provider: EditedProvider, model: EditedModel) => Promise<void>;
}

const NO_PROVIDERS: SavedProvider[] = [];
const NONE_EDITED: EditedProvider[] = [];

/** The id of a provider with models, which can only be added once it is saved. */
const savedIdOf = ({ id }: EditedProvider) => id as number;

export function useAiProviders(addToast: AddToast, enabled = true): SavedProvider[] {
	const load = useCallback(async () => {
		if (!enabled) return NO_PROVIDERS;
		return readJson<SavedProvider[]>(await api.get(route('ai-providers.index')));
	}, [enabled]);
	const { data } = useServerData(load, { initial: NO_PROVIDERS, failure: 'Failed to load the models', addToast });
	return data;
}

/** The user's providers of one type and their models, as the provider page edits them. */
export default function useProviders(type: ProviderType, addToast: AddToast): Providers {
	const load = useCallback(async () => {
		const loaded = await readJson<SavedProvider[]>(await api.get(route(`${type.providerRoute}.index`)));
		return loaded.map((provider) => formState({
			...provider,
			api_key: '',
			models: provider.models.map((model) => formState(model, true)),
		}, true));
	}, [type]);
	const { data: providers, setData: setProviders, isLoading } = useServerData(load, { initial: NONE_EDITED, failure: `Failed to load ${type.providersName}`, addToast });

	const updateProvider = (provider: EditedProvider, changes: Partial<EditedProvider>) => setProviders((current) => changed(current, provider.uid, changes));

	const updateModels = (provider: EditedProvider, change: (models: EditedModel[]) => EditedModel[]) => setProviders((current) =>
		current.map((entry) => (entry.uid === provider.uid ? { ...entry, models: change(entry.models) } : entry))
	);

	const updateModel = (provider: EditedProvider, model: EditedModel, changes: Partial<EditedModel>) => updateModels(provider, (models) => changed(models, model.uid, changes));

	const addProvider = () => setProviders((current) => [...current, formState({ ...type.newProvider, models: [] }, false)]);

	const addModel = (provider: EditedProvider) => updateModels(provider, (models) => [...models, formState(type.newModel, false)]);

	const saveProvider = async (provider: EditedProvider) => {
		updateProvider(provider, { saving: true });
		try {
			const payload = savePayload({ ...provider }, Object.keys(type.newProvider));
			const saved = await readJson<Pick<SavedProvider, 'id' | 'has_key'>>(provider.id
				? await api.patch(route(`${type.providerRoute}.update`, { provider: provider.id }), payload)
				: await api.post(route(`${type.providerRoute}.store`), payload));
			updateProvider(provider, { id: saved.id, has_key: saved.has_key, api_key: '', saving: false });
			addToast('Provider saved', 'success');
		} catch (error) {
			updateProvider(provider, { saving: false });
			addToast(failureReason(error, 'Failed to save provider'), 'error');
		}
	};

	const saveModel = async (provider: EditedProvider, model: EditedModel) => {
		updateModel(provider, model, { saving: true });
		try {
			const payload = savePayload({ ...model }, Object.keys(type.newModel));
			const saved = await readJson<SavedModel>(model.id
				? await api.patch(route(`${type.modelRoute}.update`, { provider: savedIdOf(provider), model: model.id }), payload)
				: await api.post(route(`${type.modelRoute}.store`, { provider: savedIdOf(provider) }), payload));
			updateModel(provider, model, { id: saved.id, saving: false });
			addToast('Model saved', 'success');
		} catch (error) {
			updateModel(provider, model, { saving: false });
			addToast(failureReason(error, 'Failed to save model'), 'error');
		}
	};

	const deleteProvider = async (provider: EditedProvider) => {
		try {
			if (provider.id) await readJson(await api.delete(route(`${type.providerRoute}.destroy`, { provider: provider.id })));
			setProviders((current) => current.filter((entry) => entry.uid !== provider.uid));
			addToast('Provider deleted', 'success');
		} catch (error) {
			addToast(failureReason(error, 'Failed to delete provider'), 'error');
		}
	};

	const deleteModel = async (provider: EditedProvider, model: EditedModel) => {
		try {
			if (model.id) await readJson(await api.delete(route(`${type.modelRoute}.destroy`, { provider: savedIdOf(provider), model: model.id })));
			updateModels(provider, (models) => models.filter((entry) => entry.uid !== model.uid));
			addToast('Model deleted', 'success');
		} catch (error) {
			addToast(failureReason(error, 'Failed to delete model'), 'error');
		}
	};

	return {
		providers,
		isLoading,
		addProvider,
		updateProvider,
		saveProvider,
		deleteProvider,
		addModel,
		updateModel,
		saveModel,
		deleteModel,
	};
}
