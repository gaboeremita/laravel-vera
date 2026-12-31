import { route } from 'ziggy-js';
import type { PromptSections } from '../utils/promptTree.ts';
import type { EditedSchemaField } from '../utils/providerPayloads.ts';
import { serverApi } from './serverApi.ts';

/** The types of AI provider, by the name of their routes. */
export type ProviderRoute = 'ai-providers' | 'image-gen-providers' | 'video-gen-providers' | 'voice-providers';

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

/** A provider to save. One without an id is created. */
interface ProviderUpdate {
	providerRoute: ProviderRoute;
	id?: number;
	payload: Record<string, unknown>;
}

interface ModelOfProvider {
	providerRoute: ProviderRoute;
	providerId: number;
}

/** Where a prompt for voice conversations is saved: on a voice provider, or on one of its models. */
export interface VoicePromptOwner {
	providerId: number;
	modelId?: number;
}

const MODEL_ROUTES = {
	'ai-providers': 'ai-models',
	'image-gen-providers': 'image-gen-models',
	'video-gen-providers': 'video-gen-models',
	'voice-providers': 'voice-models',
} as const satisfies Record<ProviderRoute, string>;

/** What the providers of each type are called in a sentence. */
export const PROVIDERS_NAMES: Record<ProviderRoute, string> = {
	'ai-providers': 'providers',
	'image-gen-providers': 'image generation providers',
	'video-gen-providers': 'video generation providers',
	'voice-providers': 'voice providers',
};

export const {
	useProvidersQuery,
	useSaveProviderMutation,
	useDeleteProviderMutation,
	useSaveModelMutation,
	useDeleteModelMutation,
	useSaveVoicePromptMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The user's providers of one type, with their models. */
		providers: build.query<SavedProvider[], ProviderRoute>({
			query: (providerRoute) => ({ url: route(`${providerRoute}.index`), failure: `Failed to load ${PROVIDERS_NAMES[providerRoute]}` }),
			providesTags: ['Provider'],
		}),
		saveProvider: build.mutation<Pick<SavedProvider, 'id' | 'has_key'>, ProviderUpdate>({
			query: ({ providerRoute, id, payload }) => ({
				...(id ? { url: route(`${providerRoute}.update`, { provider: id }), method: 'PATCH' } : { url: route(`${providerRoute}.store`), method: 'POST' }),
				body: payload,
				success: 'Provider saved',
				failure: 'Failed to save provider',
			}),
			invalidatesTags: ['Provider'],
		}),
		deleteProvider: build.mutation<unknown, { providerRoute: ProviderRoute; id: number }>({
			query: ({ providerRoute, id }) => ({ url: route(`${providerRoute}.destroy`, { provider: id }), method: 'DELETE', success: 'Provider deleted', failure: 'Failed to delete provider' }),
			invalidatesTags: ['Provider'],
		}),
		saveModel: build.mutation<SavedModel, ModelOfProvider & Pick<ProviderUpdate, 'id' | 'payload'>>({
			query: ({ providerRoute, providerId, id, payload }) => ({
				...(id
					? { url: route(`${MODEL_ROUTES[providerRoute]}.update`, { provider: providerId, model: id }), method: 'PATCH' }
					: { url: route(`${MODEL_ROUTES[providerRoute]}.store`, { provider: providerId }), method: 'POST' }),
				body: payload,
				success: 'Model saved',
				failure: 'Failed to save model',
			}),
			invalidatesTags: ['Provider'],
		}),
		deleteModel: build.mutation<unknown, ModelOfProvider & { id: number }>({
			query: ({ providerRoute, providerId, id }) => ({ url: route(`${MODEL_ROUTES[providerRoute]}.destroy`, { provider: providerId, model: id }), method: 'DELETE', success: 'Model deleted', failure: 'Failed to delete model' }),
			invalidatesTags: ['Provider'],
		}),
		saveVoicePrompt: build.mutation<unknown, VoicePromptOwner & { sections: PromptSections }>({
			query: ({ providerId, modelId, sections }) => ({
				url: modelId ? route('voice-models.update', { provider: providerId, model: modelId }) : route('voice-providers.update', { provider: providerId }),
				method: 'PATCH',
				body: { prompt: sections },
				success: 'Prompt saved',
				failure: 'Failed to save prompt',
			}),
			invalidatesTags: ['Provider'],
		}),
	}),
});
