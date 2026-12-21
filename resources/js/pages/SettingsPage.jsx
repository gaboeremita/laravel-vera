import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme.js';
import { hasBrandingChanges, saveBranding, toBrandingForm } from '../utils/branding.js';
import { reportChange } from '../utils/reportChange.js';
import BrandingFields from '../components/assistants/BrandingFields.jsx';
import SelectField from '../components/common/fields/SelectField.jsx';
import Header from '../components/Header.jsx';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';

function SettingsForm({ assistantId, branding, onBrandingSaved, addToast }) {
	const { theme, setTheme, availableThemes } = useTheme();
	const [selectedTheme, setSelectedTheme] = useState(theme);
	const [brandingForm, setBrandingForm] = useState(() => toBrandingForm(branding));
	const [isSaving, setIsSaving] = useState(false);

	const hasChanges = selectedTheme !== theme || hasBrandingChanges(brandingForm, branding);

	const save = () => reportChange(addToast, { failure: 'Failed to save the settings', setIsBusy: setIsSaving }, async () => {
		const saved = await saveBranding(assistantId, brandingForm, { theme: selectedTheme });
		setTheme(selectedTheme);
		onBrandingSaved(saved.branding);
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

					<BrandingFields branding={brandingForm} onChange={setBrandingForm} />
				</div>
			</div>

			<div className="px-5 py-3 border-t border-line-1 shrink-0">
				<button
					onClick={save}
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
	const { assistantId, branding, setBranding, addToast } = useOutletContext();
	const navigate = useNavigate();

	return (
		<>
			<Header
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Settings</span>
			</Header>

			{branding ? (
				<SettingsForm key={assistantId} assistantId={assistantId} branding={branding} onBrandingSaved={setBranding} addToast={addToast} />
			) : (
				<div className="flex-1 p-5">
					<span className="text-fg-3 text-sm cursor-effect">Loading...</span>
				</div>
			)}
		</>
	);
}
