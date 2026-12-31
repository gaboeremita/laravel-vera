import { skipToken } from '@reduxjs/toolkit/query/react';
import { useState } from 'react';
import { avatarBackgroundsApi, useAvatarBackgroundQuery } from '../store/avatarBackgrounds.ts';
import type { AvatarBackground, AvatarScene } from '../store/avatarBackgrounds.ts';
import { useAppDispatch } from '../store/hooks.ts';
import type { ConversationOfAssistant } from '../types/chat.ts';
import useConversationEvent from './useConversationEvent.ts';

/** The scene behind the avatar in the open conversation. After it closes, its scene stays until another one opens. */
export default function useAvatarBackground(assistantId: number | null, conversationId: number | null): AvatarScene | null {
	const dispatch = useAppDispatch();
	const [shown, setShown] = useState<ConversationOfAssistant | null>(null);
	if (assistantId && conversationId && conversationId !== shown?.conversationId) setShown({ assistantId, conversationId });
	const { currentData } = useAvatarBackgroundQuery(shown ?? skipToken);

	useConversationEvent<AvatarBackground>(shown?.conversationId, '.avatar-background.updated', ({ background }) => {
		if (shown && background) dispatch(avatarBackgroundsApi.util.updateQueryData('avatarBackground', shown, (current) => { current.background = background; }));
	});

	return currentData?.background ?? null;
}
