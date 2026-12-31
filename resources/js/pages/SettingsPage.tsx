import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme.ts';
import { hasBrandingChanges, saveBranding, toBrandingForm } from '../utils/branding.ts';
import { reportChange } from '../utils/reportChange.ts';
import BrandingFields from '../components/assistants/BrandingFields.tsx';
import CheckboxField from '../components/common/fields/CheckboxField.tsx';
import SelectField from '../components/common/fields/SelectField.tsx';
import Header from '../components/Header.tsx';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import type { AddToast } from '../hooks/useToast.ts';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { SavedSettings } from '../utils/branding.ts';

interface SettingsFormProps extends SavedSettings {
	assistantId: number;
	onSaved: (settings: SavedSettings) => void;
	addToast: AddToast;
}

function SettingsForm({ assistantId, branding, streaming, onSaved, addToast }: SettingsFormProps) {
	const { theme, setTheme, availableThemes } = useTheme();
	const [selectedTheme, setSelectedTheme] = useState(theme);
	const [streamsThinking, setStreamsThinking] = useState(streaming.thinking);
	const [streamsReplies, setStreamsReplies] = useState(streaming.replies);
	const [brandingForm, setBrandingForm] = useState(() => toBrandingForm(branding));
	const [isSaving, setIsSaving] = useState(false);

	const hasStreamingChanges = streamsThinking !== streaming.thinking || streamsReplies !== streaming.replies;
	const hasChanges = selectedTheme !== theme || hasStreamingChanges || hasBrandingChanges(brandingForm, branding);

	const save = () => reportChange(addToast, { failure: 'Failed to save the settings', setIsBusy: setIsSaving }, async () => {
		const saved = await saveBranding(assistantId, brandingForm, {
			theme: selectedTheme,
			'streaming[thinking]': Number(streamsThinking),
			'streaming[replies]': Number(streamsReplies),
		});
		setTheme(selectedTheme);
		onSaved(saved);
		setBrandingForm(toBrandingForm(saved.branding));
	});

	return (
		<>
			<div className="flex-1 overflow-y-auto p-5">
				<div className="space-y-8">
					<div className="max-w-xs">
						<SelectField label="Theme" value={selectedTheme} onChange={setSelectedTheme}>
							{availableThemes.map((name) => <option key={name} value={name}>{name.toUpperCase()}</option>)}
						</SelectField>
					</div>

					<div className="space-y-2">
						<CheckboxField label="Stream thinking" checked={streamsThinking} onChange={setStreamsThinking} />
						<CheckboxField label="Stream replies" checked={streamsReplies} onChange={setStreamsReplies} />
					</div>

					<BrandingFields branding={brandingForm} onChange={setBrandingForm} />
				</div>
			</div>

			<div className="px-5 py-3 border-t border-line-1 shrink-0">
				<button
					onClick={() => void save()}
					disabled={!hasChanges || isSaving}
					className={`w-full text-[0.75rem] tracking-[0.1em] py-2 transition-colors ${
						hasChanges && !isSaving
							? 'bg-accent/10 border border-accent text-accent hover:bg-accent/20 cursor-pointer'
							: 'bg-line-1 text-fg-3 cursor-default'
					}`}
				>
					{isSaving ? 'SAVING...' : 'SAVE SETTINGS'}
				</button>
			</div>
		</>
	);
}

export default function SettingsPage() {
	const { assistantId, branding, streaming, setSettings, addToast } = useOutletContext<AssistantContext>();
	const navigate = useNavigate();

	return (
		<>
			<Header
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => void navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Settings</span>
			</Header>

			{branding && streaming ? (
				<SettingsForm key={assistantId} assistantId={assistantId} branding={branding} streaming={streaming} onSaved={setSettings} addToast={addToast} />
			) : (
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			)}
		</>
	);
}
