import { route } from 'ziggy-js';
import type { ConversationOfAssistant } from '../types/chat.ts';
import { serverApi } from './serverApi.ts';

export interface AvatarScene {
	floor_url: string;
	surroundings_url: string;
}

/** The scene behind the avatar in a conversation. It is null until the user changes it. */
export interface AvatarBackground {
	background: AvatarScene | null;
}

export const avatarBackgroundsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		avatarBackground: build.query<AvatarBackground, ConversationOfAssistant>({
			query: ({ assistantId, conversationId }) => route('conversations.avatar-background', { assistant: assistantId, conversation: conversationId }),
		}),
	}),
});

export const { useAvatarBackgroundQuery } = avatarBackgroundsApi;
