import { useEffect } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import useSavedChats from '../hooks/useSavedChats.ts';
import { useAssistantQuery } from '../store/assistants.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { assistantClosed, assistantOpened } from '../store/portrait.ts';
import type { SavedChat } from '../store/savedChats.ts';
import { useSettingsQuery } from '../store/settings.ts';
import { changeTheme } from '../store/theme.ts';
import type { SavedSettings } from '../utils/branding.ts';

/** What the pages of an assistant get from the layout around them. `branding` and `streaming` are null until the settings load. */
export interface AssistantContext {
	assistantId: number;
	assistantName: string;
	archiveId: number | null;
	branding: SavedSettings['branding'] | null;
	streaming: SavedSettings['streaming'] | null;
	conversations: SavedChat[];
	createConversation: () => Promise<SavedChat | null>;
	renameConversation: (id: number, title: string) => Promise<unknown>;
	deleteConversation: (id: number) => Promise<unknown>;
}

export default function AssistantLayout() {
	const dispatch = useAppDispatch();
	const assistantId = Number(useParams().assistantId);
	const { currentData: assistant } = useAssistantQuery(assistantId);
	const { currentData: settings } = useSettingsQuery(assistantId);
	const { chats, create, rename, remove } = useSavedChats('conversation', assistantId);
	const theme = settings?.selected_theme ?? 'default';

	useEffect(() => {
		dispatch(assistantOpened(assistantId));
		return () => { dispatch(assistantClosed()); };
	}, [assistantId, dispatch]);

	useEffect(() => {
		dispatch(changeTheme(theme));
		return () => { dispatch(changeTheme('default')); };
	}, [theme, dispatch]);

	const context: AssistantContext = {
		assistantId,
		assistantName: assistant?.name ?? '',
		archiveId: assistant?.archive_id ?? null,
		branding: settings?.branding ?? null,
		streaming: settings?.streaming ?? null,
		conversations: chats,
		createConversation: create,
		renameConversation: rename,
		deleteConversation: remove,
	};

	return <Outlet context={context} />;
}
