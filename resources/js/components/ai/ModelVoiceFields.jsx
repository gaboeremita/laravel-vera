import { useEffect, useId, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { TextField } from '../common/FormFields.jsx';
import ModelSelect from './ModelSelect.jsx';

/**
 * LLM model, image model, voice model and voice for a character, chosen from
 * the providers set up on the AI Providers, Image Gen Providers and Voice pages.
 *
 * @param {{ aiModelId: ?number, imageGenModelId: ?number, ttsModelId: ?number, ttsVoice: ?string }} value
 * @param {function} onChange - (changes) => void, with any of aiModelId, imageGenModelId, ttsModelId, ttsVoice
 * @param {function} addToast
 */
export default function ModelVoiceFields({ value, onChange, addToast }) {
	const voiceListId = useId();
	const [aiProviders, setAiProviders] = useState([]);
	const [imageGenProviders, setImageGenProviders] = useState([]);
	const [voiceProviders, setVoiceProviders] = useState([]);
	const [voiceDraft, setVoiceDraft] = useState(value.ttsVoice ?? '');
	const [syncedVoice, setSyncedVoice] = useState(value.ttsVoice);

	if (syncedVoice !== value.ttsVoice) {
		setSyncedVoice(value.ttsVoice);
		setVoiceDraft(value.ttsVoice ?? '');
	}

	useEffect(() => {
		const load = async () => {
			try {
				const [ai, imageGen, voice] = await Promise.all(
					['ai-providers', 'image-gen-providers', 'voice-providers'].map(async (name) => readJson(await api.get(route(`${name}.index`)))),
				);
				setAiProviders(ai);
				setImageGenProviders(imageGen);
				setVoiceProviders(voice);
			} catch (error) {
				addToast(error.message || 'Failed to load models', 'error');
			}
		};
		void load();
	}, [addToast]);

	const voiceModel = voiceProviders.flatMap((provider) => provider.models).find((model) => model.id === value.ttsModelId);
	const voices = voiceModel?.voices ?? [];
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
