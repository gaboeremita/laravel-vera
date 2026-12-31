import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.ts';
import { reportChange } from '../utils/reportChange.ts';
import useServerData from './useServerData.ts';
import type { AddToast } from './useToast.ts';

/** What a conversation and a world session have in common in a list. */
export interface SavedChat {
	id: number;
	title: string | null;
	updated_at: string;
}

/** What a kind of saved chat is called, and where it lives on the server. The owner is an assistant or a world. */
interface SavedChatKind {
	record: string;
	listUrl: (ownerId: number | string, action: 'index' | 'store') => string;
	chatUrl: (ownerId: number | string, id: number, action: 'update' | 'destroy') => string;
}

interface SavedChats<Chat> {
	chats: Chat[];
	isLoading: boolean;
	create: () => Promise<Chat | null>;
	rename: (id: number, title: string) => Promise<void | null>;
	remove: (id: number) => Promise<void | null>;
}

export const CONVERSATIONS: SavedChatKind = {
	record: 'conversation',
	listUrl: (assistant, action) => route(`conversations.${action}`, { assistant }),
	chatUrl: (assistant, conversation, action) => route(`conversations.${action}`, { assistant, conversation }),
};

export const WORLD_SESSIONS: SavedChatKind = {
	record: 'session',
	listUrl: (world, action) => route(`worlds.sessions.${action}`, { world }),
	chatUrl: (world, session, action) => route(`worlds.sessions.${action}`, { world, session }),
};

/**
 * An assistant's conversations or a world's sessions, with the changes the
 * user can make to the list. A change the server refuses is shown to them and
 * leaves the list as it was.
 */
export default function useSavedChats<Chat extends SavedChat = SavedChat>({ record, listUrl, chatUrl }: SavedChatKind, ownerId: number | string, addToast: AddToast): SavedChats<Chat> {
	const load = useCallback(async () => readJson<Chat[]>(await api.get(listUrl(ownerId, 'index'))), [listUrl, ownerId]);
	const { data: chats, setData: setChats, isLoading } = useServerData<Chat[]>(load, { initial: [], failure: `Failed to load ${record}s`, addToast });

	/** Starts a chat and returns it, or null when the server refused. */
	const create = () => reportChange(addToast, { failure: `Failed to start a new ${record}` }, async () => {
		const created = await readJson<Chat>(await api.post(listUrl(ownerId, 'store')));
		setChats((current) => [created, ...current]);
		return created;
	});

	const rename = (id: number, title: string) => reportChange(addToast, { failure: `Failed to rename the ${record}` }, async () => {
		await ensureOk(await api.patch(chatUrl(ownerId, id, 'update'), { title }));
		setChats((current) => current.map((chat) => (chat.id === id ? { ...chat, title } : chat)));
	});

	const remove = (id: number) => reportChange(addToast, { failure: `Failed to delete the ${record}` }, async () => {
		await ensureOk(await api.delete(chatUrl(ownerId, id, 'destroy')));
		setChats((current) => current.filter((chat) => chat.id !== id));
	});

	return { chats, isLoading, create, rename, remove };
}
