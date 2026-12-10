import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../utils/api.js';
import { reportChange } from '../utils/reportChange.js';
import useServerData from './useServerData.js';

/** Where each kind of saved chat lives on the server, and what it belongs to. */
export const CONVERSATIONS = { routes: 'conversations', owner: 'assistant', record: 'conversation' };
export const WORLD_SESSIONS = { routes: 'worlds.sessions', owner: 'world', record: 'session' };

/**
 * An assistant's conversations or a world's sessions, with the changes the
 * user can make to the list. A change the server refuses is shown to them and
 * leaves the list as it was.
 */
export default function useSavedChats({ routes, owner, record }, ownerId, addToast) {
	const load = useCallback(async () => readJson(await api.get(route(`${routes}.index`, { [owner]: ownerId }))), [routes, owner, ownerId]);
	const { data: chats, setData: setChats, isLoading } = useServerData(load, { initial: [], failure: `Failed to load ${record}s`, addToast });

	const urlOf = (id, action) => route(`${routes}.${action}`, { [owner]: ownerId, [record]: id });

	/** Starts a chat and returns it, or null when the server refused. */
	const create = () => reportChange(addToast, { failure: `Failed to start a new ${record}` }, async () => {
		const created = await readJson(await api.post(route(`${routes}.store`, { [owner]: ownerId })));
		setChats((current) => [created, ...current]);
		return created;
	});

	const rename = (id, title) => reportChange(addToast, { failure: `Failed to rename the ${record}` }, async () => {
		await ensureOk(await api.patch(urlOf(id, 'update'), { title }));
		setChats((current) => current.map((chat) => (chat.id === id ? { ...chat, title } : chat)));
	});

	const remove = (id) => reportChange(addToast, { failure: `Failed to delete the ${record}` }, async () => {
		await ensureOk(await api.delete(urlOf(id, 'destroy')));
		setChats((current) => current.filter((chat) => chat.id !== id));
	});

	return { chats, isLoading, create, rename, remove };
}
