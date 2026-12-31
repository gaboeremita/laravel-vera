import { useCreateSavedChatMutation, useDeleteSavedChatMutation, useRenameSavedChatMutation, useSavedChatsQuery } from '../store/savedChats.ts';
import type { SavedChat, SavedChatList } from '../store/savedChats.ts';

interface SavedChats {
	chats: SavedChat[];
	isLoading: boolean;
	create: () => Promise<SavedChat | null>;
	rename: (id: number, title: string) => Promise<unknown>;
	remove: (id: number) => Promise<unknown>;
}

const NO_CHATS: SavedChat[] = [];

/**
 * An assistant's conversations or a world's sessions, with the changes the
 * user can make to the list. A change the server refuses is shown to them and
 * leaves the list as it was.
 */
export default function useSavedChats(kind: SavedChatList['kind'], ownerId: number): SavedChats {
	const list: SavedChatList = { kind, ownerId };
	const { currentData: chats = NO_CHATS, isLoading } = useSavedChatsQuery(list);
	const [createChat] = useCreateSavedChatMutation();
	const [renameChat] = useRenameSavedChatMutation();
	const [deleteChat] = useDeleteSavedChatMutation();

	return {
		chats,
		isLoading,
		create: async () => (await createChat(list)).data ?? null,
		rename: (id, title) => renameChat({ ...list, id, title }),
		remove: (id) => deleteChat({ ...list, id }),
	};
}
