import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import { changed, formState } from '../utils/editableRecords.js';
import { savePayload } from '../utils/providerPayloads.js';
import useServerData from './useServerData.js';

export function useAiProviders(addToast, enabled = true) {
	const load = useCallback(async () => {
		if (!enabled) return [];
		return readJson(await api.get(route('ai-providers.index')));
	}, [enabled]);
	const { data } = useServerData(load, { initial: [], failure: 'Failed to load the models', addToast });
	return data;
}

/**
 * The user's providers of one type and their models, as the provider page edits them.
 *
 * @param {object} type - one of PROVIDER_TYPES
 */
export default function useProviders(type, addToast) {
	const load = useCallback(async () => {
		const loaded = await readJson(await api.get(route(`${type.providerRoute}.index`)));
		return loaded.map((provider) => formState({
			...provider,
			api_key: '',
			models: provider.models.map((model) => formState(model, true)),
		}, true));
	}, [type]);
	const { data: providers, setData: setProviders, isLoading } = useServerData(load, { initial: [], failure: `Failed to load ${type.providersName}`, addToast });

	const updateProvider = (provider, changes) => setProviders((current) => changed(current, provider.uid, changes));

	const updateModels = (provider, change) => setProviders((current) =>
		current.map((entry) => (entry.uid === provider.uid ? { ...entry, models: change(entry.models) } : entry))
	);

	const updateModel = (provider, model, changes) => updateModels(provider, (models) => changed(models, model.uid, changes));

	const addProvider = () => setProviders((current) => [...current, formState({ ...type.newProvider, models: [] }, false)]);

	const addModel = (provider) => updateModels(provider, (models) => [...models, formState(type.newModel, false)]);

	const saveProvider = async (provider) => {
		updateProvider(provider, { saving: true });
		try {
			const payload = savePayload(provider, Object.keys(type.newProvider));
			const saved = await readJson(provider.id
				? await api.patch(route(`${type.providerRoute}.update`, { provider: provider.id }), payload)
				: await api.post(route(`${type.providerRoute}.store`), payload));
			updateProvider(provider, { id: saved.id, has_key: saved.has_key, api_key: '', saving: false });
			addToast('Provider saved', 'success');
		} catch (error) {
			updateProvider(provider, { saving: false });
			addToast(error.message || 'Failed to save provider', 'error');
		}
	};

	const saveModel = async (provider, model) => {
		updateModel(provider, model, { saving: true });
		try {
			const payload = savePayload(model, Object.keys(type.newModel));
			const saved = await readJson(model.id
				? await api.patch(route(`${type.modelRoute}.update`, { provider: provider.id, model: model.id }), payload)
				: await api.post(route(`${type.modelRoute}.store`, { provider: provider.id }), payload));
			updateModel(provider, model, { id: saved.id, saving: false });
			addToast('Model saved', 'success');
		} catch (error) {
			updateModel(provider, model, { saving: false });
			addToast(error.message || 'Failed to save model', 'error');
		}
	};

	const deleteProvider = async (provider) => {
		try {
			if (provider.id) await readJson(await api.delete(route(`${type.providerRoute}.destroy`, { provider: provider.id })));
			setProviders((current) => current.filter((entry) => entry.uid !== provider.uid));
			addToast('Provider deleted', 'success');
		} catch (error) {
			addToast(error.message || 'Failed to delete provider', 'error');
		}
	};

	const deleteModel = async (provider, model) => {
		try {
			if (model.id) await readJson(await api.delete(route(`${type.modelRoute}.destroy`, { provider: provider.id, model: model.id })));
			updateModels(provider, (models) => models.filter((entry) => entry.uid !== model.uid));
			addToast('Model deleted', 'success');
		} catch (error) {
			addToast(error.message || 'Failed to delete model', 'error');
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
