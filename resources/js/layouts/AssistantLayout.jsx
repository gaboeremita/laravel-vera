import { useState, useEffect, useEffectEvent } from 'react';
import { Outlet, useParams, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import useSavedChats, { CONVERSATIONS } from '../hooks/useSavedChats.js';
import { useTheme } from '../hooks/useTheme.js';

export default function AssistantLayout() {
	const assistantId = Number(useParams().assistantId);
	const parentContext = useOutletContext();
	const { setActiveAssistantId, addToast } = parentContext;
	const { setTheme, setAvailableThemes } = useTheme();
	const { chats, create, rename, remove } = useSavedChats(CONVERSATIONS, assistantId, addToast);
	const [assistantName, setAssistantName] = useState('');
	const [archiveId, setArchiveId] = useState(null);
	const [loadedSettings, setLoadedSettings] = useState(null);
	const settings = loadedSettings?.assistantId === assistantId ? loadedSettings : null;
	const loadEmotions = useEffectEvent((id) => parentContext.fetchEmotions(id));

	useEffect(() => {
		let isCurrent = true;
		const load = async (url, failure, apply) => {
			try {
				const loaded = await readJson(await api.get(url));
				if (isCurrent) apply(loaded);
			} catch (error) {
				if (isCurrent) addToast(error.message || failure, 'error');
			}
		};

		setActiveAssistantId(assistantId);
		void loadEmotions(assistantId);
		void load(route('assistants.show', { assistant: assistantId }), 'Failed to load the assistant', (assistant) => {
			setAssistantName(assistant.name);
			setArchiveId(assistant.archive_id ?? null);
		});
		void load(route('settings.show', { assistant: assistantId }), 'Failed to load the settings', ({ available_themes: themes, selected_theme: theme, branding, streaming }) => {
			setAvailableThemes(themes ?? []);
			setTheme(theme);
			setLoadedSettings({ assistantId, branding, streaming });
		});

		return () => {
			isCurrent = false;
			setActiveAssistantId(null);
			setTheme('default');
		};
	}, [assistantId, setActiveAssistantId, addToast, setAvailableThemes, setTheme]);

	return (
		<Outlet
			context={{
				...parentContext,
				assistantId,
				assistantName,
				archiveId,
				branding: settings?.branding ?? null,
				streaming: settings?.streaming ?? null,
				setSettings: ({ branding, streaming }) => setLoadedSettings({ assistantId, branding, streaming }),
				conversations: chats,
				createConversation: create,
				renameConversation: rename,
				deleteConversation: remove,
			}}
		/>
	);
}
