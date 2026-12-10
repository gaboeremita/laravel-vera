import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { useTheme } from '../hooks/useTheme.js';
import { api, ensureOk } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import Header from '../components/Header.jsx';
import { getAssistantMenuItems } from '../utils/assistantMenu.jsx';

export default function SettingsPage() {
	const { theme, setTheme, availableThemes } = useTheme();
	const { assistantId, addToast } = useOutletContext();
	const [selectedTheme, setSelectedTheme] = useState(theme);
	const [isSaving, setIsSaving] = useState(false);
	const navigate = useNavigate();

	const hasChanges = selectedTheme !== theme;

	const save = () => reportChange(addToast, { failure: 'Failed to save the theme', setIsBusy: setIsSaving }, async () => {
		await ensureOk(await api.put(route('settings.update', { assistant: assistantId }), { theme: selectedTheme }));
		setTheme(selectedTheme);
	});

	return (
		<>
			<Header
				menuItems={getAssistantMenuItems(assistantId)}
				onBack={() => navigate(-1)}
			>
				<span className="text-fg-2 text-sm tracking-[0.05em]">Settings</span>
			</Header>

			<div className="flex-1 overflow-y-auto p-5">
				<div className="space-y-6">
					<div className="flex items-center gap-4">
						<label className="text-fg-3 text-[0.7rem] tracking-[0.15em] uppercase">
							Theme:
						</label>
						<select
							value={selectedTheme}
							onChange={(e) => setSelectedTheme(e.target.value)}
							className="bg-bg-1 border border-line-1 text-fg-1 text-[0.75rem] tracking-[0.1em] px-4 py-1.5 cursor-pointer outline-none focus:border-accent transition-colors"
						>
							{availableThemes.map((t) => (
								<option key={t} value={t}>
									{t.toUpperCase()}
								</option>
							))}
						</select>
					</div>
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
