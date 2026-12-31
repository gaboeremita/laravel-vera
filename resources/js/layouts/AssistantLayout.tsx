import { useState, useEffect, useEffectEvent } from 'react';
import { Outlet, useParams, useOutletContext } from 'react-router-dom';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.ts';
import useSavedChats, { CONVERSATIONS } from '../hooks/useSavedChats.ts';
import { useTheme } from '../hooks/useTheme.ts';
import type { SavedChat } from '../hooks/useSavedChats.ts';
import type { Assistant } from '../types/assistants.ts';
import type { SavedSettings } from '../utils/branding.ts';
import { failureReason } from '../utils/reportChange.ts';
import type { LayoutContext } from './AuthenticatedLayout.tsx';

/** What the pages of an assistant get from the layouts around them. `branding` and `streaming` are null until the settings load. */
export interface AssistantContext extends LayoutContext {
	assistantId: number;
	assistantName: string;
	archiveId: number | null;
	branding: SavedSettings['branding'] | null;
	streaming: SavedSettings['streaming'] | null;
	setSettings: (settings: SavedSettings) => void;
	conversations: SavedChat[];
	createConversation: () => Promise<SavedChat | null>;
	renameConversation: (id: number, title: string) => Promise<unknown>;
	deleteConversation: (id: number) => Promise<unknown>;
}

/** What a page gets that opens both on its own and inside an assistant. */
export type OptionalAssistantContext = LayoutContext & Partial<AssistantContext>;

interface AssistantSettings extends SavedSettings {
	available_themes: string[];
	selected_theme: string;
}

interface LoadedSettings extends SavedSettings {
	assistantId: number;
}

export default function AssistantLayout() {
	const assistantId = Number(useParams().assistantId);
	const parentContext = useOutletContext<LayoutContext>();
	const { setActiveAssistantId, addToast } = parentContext;
	const { setTheme, setAvailableThemes } = useTheme();
	const { chats, create, rename, remove } = useSavedChats(CONVERSATIONS, assistantId, addToast);
	const [assistantName, setAssistantName] = useState('');
	const [archiveId, setArchiveId] = useState<number | null>(null);
	const [loadedSettings, setLoadedSettings] = useState<LoadedSettings | null>(null);
	const settings = loadedSettings?.assistantId === assistantId ? loadedSettings : null;
	const loadEmotions = useEffectEvent((id: number) => parentContext.fetchEmotions(id));

	useEffect(() => {
		let isCurrent = true;
		const load = async <Loaded,>(url: string, failure: string, apply: (loaded: Loaded) => void) => {
			try {
				const loaded = await readJson<Loaded>(await api.get(url));
				if (isCurrent) apply(loaded);
			} catch (error) {
				if (isCurrent) addToast(failureReason(error, failure), 'error');
			}
		};

		setActiveAssistantId(assistantId);
		void loadEmotions(assistantId);
		void load<Assistant>(route('assistants.show', { assistant: assistantId }), 'Failed to load the assistant', (assistant) => {
			setAssistantName(assistant.name);
			setArchiveId(assistant.archive_id);
		});
		void load<AssistantSettings>(route('settings.show', { assistant: assistantId }), 'Failed to load the settings', ({ available_themes: themes, selected_theme: theme, branding, streaming }) => {
			setAvailableThemes(themes);
			setTheme(theme);
			setLoadedSettings({ assistantId, branding, streaming });
		});

		return () => {
			isCurrent = false;
			setActiveAssistantId(null);
			setTheme('default');
		};
	}, [assistantId, setActiveAssistantId, addToast, setAvailableThemes, setTheme]);

	const context: AssistantContext = {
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
	};

	return <Outlet context={context} />;
}
