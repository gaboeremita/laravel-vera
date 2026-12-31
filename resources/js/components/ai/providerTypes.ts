import type { ComponentType } from 'react';
import type { EditedModel, EditedProvider, ProviderType } from '../../hooks/useProviders.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import type { EditedSchemaField, SchemaFieldType } from '../../utils/providerPayloads.ts';
import LlmModelFields from './LlmModelFields.tsx';
import ModelAccordion from './ModelAccordion.tsx';
import PromptAndSchemaFields from './PromptAndSchemaFields.tsx';
import VoiceModelAccordion from './VoiceModelAccordion.tsx';
import { VoiceProviderConfiguration, VoiceProviderDetails } from './VoiceProviderFields.tsx';

export interface ProviderFieldsProps {
	provider: EditedProvider;
	onUpdate: (changes: Partial<EditedProvider>) => void;
}

export interface ProviderDetailsProps {
	provider: EditedProvider;
	providerId: number;
	addToast: AddToast;
}

export interface ModelFieldsProps {
	model: EditedModel;
	onUpdate: (changes: Partial<EditedModel>) => void;
}

export interface ModelAccordionProps extends ModelFieldsProps {
	type: ProviderPageType;
	provider: EditedProvider;
	isActive: boolean;
	activeVoice: string | null;
	onSave: () => void;
	onDelete: () => void;
	onSelect: () => void;
	onSelectVoice: (voice: string) => void;
	onDeselect: () => void;
	addToast: AddToast;
}

/** A type of AI provider with what its page shows. `ConfigurationFields`, `Details` and `ModelFields` are the form parts only some types have. */
export interface ProviderPageType extends ProviderType {
	title: string;
	formats: Record<string, string>;
	examples: Record<'providerName' | 'url' | 'apiKey' | 'modelName' | 'endpoint', string>;
	ConfigurationFields: ComponentType<ProviderFieldsProps>;
	Details?: ComponentType<ProviderDetailsProps>;
	ModelAccordion: ComponentType<ModelAccordionProps>;
	ModelFields?: ComponentType<ModelFieldsProps>;
}

const optionalField = (name: string, type: SchemaFieldType): EditedSchemaField => ({ name, type, required: false, section: 'primary' });

/**
 * What differs between the types of AI provider. The keys of `newProvider` and
 * `newModel` are the fields sent when saving.
 */
export const PROVIDER_TYPES: Record<'ai' | 'imageGen' | 'videoGen' | 'voice', ProviderPageType> = {
	ai: {
		title: 'AI Providers',
		providersName: 'providers',
		providerRoute: 'ai-providers',
		modelRoute: 'ai-models',
		modelSetting: 'ai_model_id',
		formats: { generic: 'Generic (OpenAI-compatible)', anthropic: 'Anthropic' },
		newProvider: { name: '', url: '', api_key: '', format: 'generic', prompt: '', config_schema: [] },
		newModel: {
			name: '',
			endpoint: '',
			thinking_key: '',
			supports_tools: false,
			cache_marks: false,
			conversation_key_field: '',
			context_size: null,
			prompt: '',
			config: '',
			additional_config: '',
		},
		examples: {
			providerName: 'e.g. OpenRouter',
			url: 'e.g. https://openrouter.ai/api/v1/chat/completions',
			apiKey: 'Enter API key',
			modelName: 'e.g. Gemma 4',
			endpoint: 'e.g. google/gemma-4-26b-a4b-it',
		},
		ConfigurationFields: PromptAndSchemaFields,
		ModelAccordion,
		ModelFields: LlmModelFields,
	},
	imageGen: {
		title: 'Image Gen Providers',
		providersName: 'image generation providers',
		providerRoute: 'image-gen-providers',
		modelRoute: 'image-gen-models',
		modelSetting: 'image_gen_model_id',
		formats: { openrouter: 'OpenRouter', openai_compatible: 'OpenAI-Compatible (OpenAI, Ollama, ...)' },
		newProvider: { name: '', url: '', api_key: '', format: 'openrouter', prompt: '', config_schema: [] },
		newModel: { name: '', endpoint: '', prompt: '', config: '', additional_config: '' },
		examples: {
			providerName: 'e.g. OpenRouter',
			url: 'e.g. https://openrouter.ai/api/v1/images',
			apiKey: 'Enter API key (leave blank for Ollama)',
			modelName: 'e.g. Seedream 4.5',
			endpoint: 'e.g. bytedance-seed/seedream-4.5',
		},
		ConfigurationFields: PromptAndSchemaFields,
		ModelAccordion,
	},
	videoGen: {
		title: 'Video Gen Providers',
		providersName: 'video generation providers',
		providerRoute: 'video-gen-providers',
		modelRoute: 'video-gen-models',
		modelSetting: 'video_gen_model_id',
		formats: { openrouter: 'OpenRouter' },
		newProvider: {
			name: '',
			url: 'https://openrouter.ai/api/v1/videos',
			api_key: '',
			format: 'openrouter',
			prompt: '',
			config_schema: [
				optionalField('duration', 'integer'),
				optionalField('resolution', 'string'),
				optionalField('aspect_ratio', 'string'),
				optionalField('generate_audio', 'boolean'),
				optionalField('timeout', 'integer'),
			],
		},
		newModel: { name: '', endpoint: '', prompt: '', config: '', additional_config: '' },
		examples: {
			providerName: 'e.g. OpenRouter',
			url: 'e.g. https://openrouter.ai/api/v1/videos',
			apiKey: 'Enter API key',
			modelName: 'e.g. Seedance 2.0',
			endpoint: 'e.g. bytedance/seedance-2.0',
		},
		ConfigurationFields: PromptAndSchemaFields,
		ModelAccordion,
	},
	voice: {
		title: 'Voice',
		providersName: 'voice providers',
		providerRoute: 'voice-providers',
		modelRoute: 'voice-models',
		modelSetting: 'tts_model_id',
		voiceSetting: 'tts_voice',
		formats: {
			openai_compatible: 'OpenAI-compatible (self-hosted)',
			openai_tts: 'OpenAI TTS',
			deepgram: 'Deepgram',
			elevenlabs: 'ElevenLabs',
		},
		newProvider: { name: '', url: '', api_key: '', format: 'openai_compatible', instructions: '' },
		newModel: { name: '', endpoint: '', voices: [], config: '' },
		examples: {
			providerName: 'e.g. Deepgram',
			url: 'e.g. https://api.deepgram.com',
			apiKey: 'Enter API key',
			modelName: 'e.g. Aura 2',
			endpoint: 'e.g. v1/speak',
		},
		ConfigurationFields: VoiceProviderConfiguration,
		Details: VoiceProviderDetails,
		ModelAccordion: VoiceModelAccordion,
	},
};
