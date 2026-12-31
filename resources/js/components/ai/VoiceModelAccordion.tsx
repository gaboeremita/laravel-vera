import { useState } from 'react';
import { route } from 'ziggy-js';
import { voiceNames } from '../../utils/providerPayloads.ts';
import CollapsibleSection from '../common/CollapsibleSection.tsx';
import JsonField from '../common/fields/JsonField.tsx';
import TextAreaField from '../common/fields/TextAreaField.tsx';
import TextField from '../common/fields/TextField.tsx';
import ModelFrame, { SaveModelButton } from './ModelFrame.tsx';
import type { ModelAccordionProps } from './providerTypes.ts';
import VoicePromptEditor from './VoicePromptEditor.tsx';

export default function VoiceModelAccordion({ type, provider, model, isActive, activeVoice, onUpdate, onSave, onDelete, onSelectVoice, onDeselect, addToast }: ModelAccordionProps) {
	const savedVoice = isActive ? activeVoice ?? '' : '';
	const [voiceInput, setVoiceInput] = useState(savedVoice);
	const [lastSavedVoice, setLastSavedVoice] = useState(savedVoice);
	const voices = voiceNames(model.voices);
	const voiceListId = `voices-${model.uid}`;

	if (savedVoice !== lastSavedVoice) {
		setLastSavedVoice(savedVoice);
		setVoiceInput(savedVoice);
	}

	const commitVoice = () => {
		const voice = voiceInput.trim();
		if (voice && voice !== savedVoice) onSelectVoice(voice);
	};

	return (
		<ModelFrame model={model} isActive={isActive} onUpdate={onUpdate} onDelete={onDelete} onDeselect={onDeselect}>
			<CollapsibleSection title="Configuration" initiallyOpen={!model.id}>
				<TextField label="Model Name" value={model.name} onChange={(name) => onUpdate({ name })} placeholder={type.examples.modelName} />
				<TextField
					label="Endpoint"
					hint="path appended to the provider's URL"
					value={model.endpoint}
					onChange={(endpoint) => onUpdate({ endpoint })}
					placeholder={type.examples.endpoint}
				/>
				<TextAreaField
					label="Voices"
					hint="one per line"
					value={Array.isArray(model.voices) ? model.voices.join('\n') : model.voices}
					onChange={(text) => onUpdate({ voices: text })}
					rows={4}
					monospace
					placeholder={'aura-2-thalia-en\naura-2-luna-en'}
				/>
				<JsonField label="Config" hint="JSON, optional" value={model.config} onChange={(config) => onUpdate({ config })} />
				<SaveModelButton model={model} onSave={onSave} />
			</CollapsibleSection>

			{model.id && provider.id && (
				<>
					<div>
						<TextField
							label="Voice"
							hint={!isActive && 'picking a voice activates this model'}
							value={voiceInput}
							onChange={setVoiceInput}
							list={voiceListId}
							onBlur={commitVoice}
							onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
							placeholder="Exact voice name — check the provider's own UI for what's actually loaded"
						/>
						<datalist id={voiceListId}>
							{voices.map((voice) => <option key={voice} value={voice} />)}
						</datalist>
						{voices.length > 0 && (
							<div className="text-fg-3 text-[0.65rem] mt-1">
								Seeded as of setup: {voices.slice(0, 6).join(', ')}
								{voices.length > 6 && ` +${voices.length - 6} more (start typing to autocomplete)`} — may be stale if the model was swapped externally.
							</div>
						)}
					</div>
					<VoicePromptEditor
						label="Model Prompt"
						hint="injected into voice-mode conversations while this model is active"
						prompt={typeof model.prompt === 'string' ? null : model.prompt}
						url={route('voice-models.update', { provider: provider.id, model: model.id })}
						addToast={addToast}
					/>
				</>
			)}
		</ModelFrame>
	);
}
