import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import useFreshAnswer from '../hooks/useFreshAnswer.ts';
import { useSaveBrandingMutation, useSettingsQuery } from '../store/settings.ts';
import { hasBrandingChanges, toBrandingForm } from '../utils/branding.ts';
import BrandingFields from '../components/assistants/BrandingFields.tsx';
import CheckboxField from '../components/common/fields/CheckboxField.tsx';
import SelectField from '../components/common/fields/SelectField.tsx';
import Header from '../components/Header.tsx';
import { getAssistantMenuItems } from '../utils/assistantMenu.tsx';
import type { AssistantContext } from '../layouts/AssistantLayout.tsx';
import type { Settings } from '../store/settings.ts';

function SettingsForm({ assistantId, settings }: { assistantId: number; settings: Settings }) {
	const { selected_theme: theme, available_themes: availableThemes, streaming, branding } = settings;
	const [saveBranding, { isLoading: isSaving }] = useSaveBrandingMutation();
	const [selectedTheme, setSelectedTheme] = useState(theme);
	const [streamsThinking, setStreamsThinking] = useState(streaming.thinking);
	const [streamsReplies, setStreamsReplies] = useState(streaming.replies);
	const [brandingForm, setBrandingForm] = useState(() => toBrandingForm(branding));

	const hasStreamingChanges = streamsThinking !== streaming.thinking || streamsReplies !== streaming.replies;
	const hasChanges = selectedTheme !== theme || hasStreamingChanges || hasBrandingChanges(brandingForm, branding);

	const save = async () => {
		const { data: saved } = await saveBranding({
			assistantId,
			form: brandingForm,
			theme: selectedTheme,
			streaming: { thinking: streamsThinking, replies: streamsReplies },
			messages: { failure: 'Failed to save the settings' },
		});
		if (saved) setBrandingForm(toBrandingForm(saved.branding));
	};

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
	const { assistantId } = useOutletContext<AssistantContext>();
	const navigate = useNavigate();
	const { data: settings, ...query } = useSettingsQuery(assistantId);
	const { isLoading, hasFailed } = useFreshAnswer(query);

	return (
		<>
			<Header
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => void navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Settings</span>
			</Header>

			{settings && !isLoading && !hasFailed ? (
				<SettingsForm assistantId={assistantId} settings={settings} />
			) : (
				<div className="flex-1 p-5">
					{hasFailed
						? <p className="text-danger text-sm">The settings couldn't be loaded. Reload the page to try again.</p>
						: <span className="text-fg-3 text-sm cursor-effect">Loading...</span>}
				</div>
			)}
		</>
	);
}
