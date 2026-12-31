import { useId, useState } from 'react';
import { route } from 'ziggy-js';
import type { SavedProvider } from '../../hooks/useProviders.ts';
import useServerData from '../../hooks/useServerData.ts';
import type { AddToast } from '../../hooks/useToast.ts';
import { api, readJson } from '../../utils/api.ts';
import type { ModelVoice } from '../../utils/modelVoiceSettings.ts';
import { voiceNames } from '../../utils/providerPayloads.ts';
import TextField from '../common/fields/TextField.tsx';
import ModelSelect from './ModelSelect.tsx';

interface ModelVoiceFieldsProps {
	value: ModelVoice;
	onChange: (changes: Partial<ModelVoice>) => void;
	aiProviders: SavedProvider[];
	addToast: AddToast;
}

interface LoadedProviders {
	imageGen: SavedProvider[];
	voice: SavedProvider[];
}

const NO_PROVIDERS: LoadedProviders = { imageGen: [], voice: [] };

const loadProviders = async (): Promise<LoadedProviders> => {
	const [imageGen, voice] = await Promise.all([
		api.get(route('image-gen-providers.index')).then((response) => readJson<SavedProvider[]>(response)),
		api.get(route('voice-providers.index')).then((response) => readJson<SavedProvider[]>(response)),
	]);
	return { imageGen, voice };
};

export default function ModelVoiceFields({ value, onChange, aiProviders, addToast }: ModelVoiceFieldsProps) {
	const voiceListId = useId();
	const { data: providers } = useServerData(loadProviders, { initial: NO_PROVIDERS, failure: 'Failed to load models', addToast });
	const [voiceDraft, setVoiceDraft] = useState(value.ttsVoice ?? '');
	const [syncedVoice, setSyncedVoice] = useState(value.ttsVoice);

	if (syncedVoice !== value.ttsVoice) {
		setSyncedVoice(value.ttsVoice);
		setVoiceDraft(value.ttsVoice ?? '');
	}

	const voiceModel = providers.voice.flatMap((provider) => provider.models).find((model) => model.id === value.ttsModelId);
	const voices = voiceNames(voiceModel?.voices);
	const commitVoice = () => {
		const voice = voiceDraft.trim() || null;
		if (voice !== (value.ttsVoice ?? null)) onChange({ ttsVoice: voice });
	};

	return (
		<>
			<ModelSelect
				label="LLM Model"
				hint="(living in a world needs a model that supports tool calling)"
				emptyLabel="— Default model —"
				providers={aiProviders}
				value={value.aiModelId}
				onChange={(aiModelId) => onChange({ aiModelId })}
				describe={(model) => (model.supports_tools ? ' · tools' : '')}
			/>
			<ModelSelect
				label="Image Model"
				emptyLabel="— Default image model —"
				providers={providers.imageGen}
				value={value.imageGenModelId}
				onChange={(imageGenModelId) => onChange({ imageGenModelId })}
			/>
			<ModelSelect
				label="Voice Model"
				emptyLabel="— Default voice —"
				providers={providers.voice}
				value={value.ttsModelId}
				onChange={(ttsModelId) => onChange({ ttsModelId, ttsVoice: null })}
			/>

			{value.ttsModelId && (
				<div>
					<TextField
						label="Voice"
						list={voiceListId}
						value={voiceDraft}
						onChange={setVoiceDraft}
						onBlur={commitVoice}
						onKeyDown={(event) => { if (event.key === 'Enter') commitVoice(); }}
						placeholder={voices[0] ? `e.g. ${voices[0]}` : 'Voice name'}
					/>
					<datalist id={voiceListId}>
						{voices.map((voice) => <option key={voice} value={voice} />)}
					</datalist>
				</div>
			)}
		</>
	);
}
