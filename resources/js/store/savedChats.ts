import { route } from 'ziggy-js';
import { serverApi } from './serverApi.ts';

/** What a conversation and a world session have in common in a list. */
export interface SavedChat {
	id: number;
	title: string | null;
	updated_at: string;
	/** The session a conversation with a resident belongs to. */
	world_session_id?: number | null;
}

/** A list of chats: an assistant's conversations or a world's sessions. The owner is the assistant or the world. */
export interface SavedChatList {
	kind: 'conversation' | 'session';
	ownerId: number;
}

type ChatInList = SavedChatList & { id: number };

const listUrl = ({ kind, ownerId }: SavedChatList, action: 'index' | 'store') => (kind === 'conversation'
	? route(`conversations.${action}`, { assistant: ownerId })
	: route(`worlds.sessions.${action}`, { world: ownerId }));

const chatUrl = ({ kind, ownerId, id }: ChatInList, action: 'update' | 'destroy') => (kind === 'conversation'
	? route(`conversations.${action}`, { assistant: ownerId, conversation: id })
	: route(`worlds.sessions.${action}`, { world: ownerId, session: id }));

const savedChatsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		savedChats: build.query<SavedChat[], SavedChatList>({
			query: (list) => ({ url: listUrl(list, 'index'), failure: `Failed to load ${list.kind}s` }),
			providesTags: ['SavedChat'],
		}),
		createSavedChat: build.mutation<SavedChat, SavedChatList>({
			query: (list) => ({ url: listUrl(list, 'store'), method: 'POST', failure: `Failed to start a new ${list.kind}` }),
			invalidatesTags: ['SavedChat'],
		}),
		/** The new title shows at once, and is taken back when the server refuses it. */
		renameSavedChat: build.mutation<unknown, ChatInList & { title: string }>({
			query: ({ title, ...chat }) => ({ url: chatUrl(chat, 'update'), method: 'PATCH', body: { title }, failure: `Failed to rename the ${chat.kind}` }),
			onQueryStarted: async ({ kind, ownerId, id, title }, { dispatch, queryFulfilled }) => {
				const shown = dispatch(savedChatsApi.util.updateQueryData('savedChats', { kind, ownerId }, (chats) => {
					const renamed = chats.find((chat) => chat.id === id);
					if (renamed) renamed.title = title;
				}));
				await queryFulfilled.catch(shown.undo);
			},
		}),
		deleteSavedChat: build.mutation<unknown, ChatInList>({
			query: (chat) => ({ url: chatUrl(chat, 'destroy'), method: 'DELETE', failure: `Failed to delete the ${chat.kind}` }),
			invalidatesTags: ['SavedChat'],
		}),
	}),
});

export const { useSavedChatsQuery, useCreateSavedChatMutation, useRenameSavedChatMutation, useDeleteSavedChatMutation } = savedChatsApi;
