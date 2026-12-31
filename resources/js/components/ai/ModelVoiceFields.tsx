import { useId, useState } from 'react';
import useSavedProviders from '../../hooks/useSavedProviders.ts';
import type { SavedProvider } from '../../store/providers.ts';
import type { ModelVoice } from '../../utils/modelVoiceSettings.ts';
import { voiceNames } from '../../utils/providerPayloads.ts';
import TextField from '../common/fields/TextField.tsx';
import ModelSelect from './ModelSelect.tsx';

interface ModelVoiceFieldsProps {
	value: ModelVoice;
	onChange: (changes: Partial<ModelVoice>) => void;
	aiProviders: SavedProvider[];
}

export default function ModelVoiceFields({ value, onChange, aiProviders }: ModelVoiceFieldsProps) {
	const voiceListId = useId();
	const imageGenProviders = useSavedProviders('image-gen-providers');
	const voiceProviders = useSavedProviders('voice-providers');
	const [voiceDraft, setVoiceDraft] = useState(value.ttsVoice ?? '');
	const [syncedVoice, setSyncedVoice] = useState(value.ttsVoice);

	if (syncedVoice !== value.ttsVoice) {
		setSyncedVoice(value.ttsVoice);
		setVoiceDraft(value.ttsVoice ?? '');
	}

	const voiceModel = voiceProviders.flatMap((provider) => provider.models).find((model) => model.id === value.ttsModelId);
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
				providers={imageGenProviders}
				value={value.imageGenModelId}
				onChange={(imageGenModelId) => onChange({ imageGenModelId })}
			/>
			<ModelSelect
				label="Voice Model"
				emptyLabel="— Default voice —"
				providers={voiceProviders}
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
