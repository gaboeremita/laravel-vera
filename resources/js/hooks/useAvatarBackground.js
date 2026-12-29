import { useEffect, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import echo from '../echo.js';

export default function useAvatarBackground(assistantId, conversationId, active) {
	const [background, setBackground] = useState(null);
	const [inProgress, setInProgress] = useState(false);

	// Turning inactive stops listening and keeps the last known background visible.
	const [wasActive, setWasActive] = useState(active);
	if (active !== wasActive) {
		setWasActive(active);
		if (!active) setInProgress(false);
	}

	const [shownConversationId, setShownConversationId] = useState(conversationId);
	if (conversationId && conversationId !== shownConversationId) {
		setShownConversationId(conversationId);
		setBackground(null);
		setInProgress(false);
	}

	useEffect(() => {
		if (!active || !assistantId || !conversationId) return;

		let cancelled = false;

		const applyStatus = (data) => {
			if (cancelled) return;
			setInProgress(data.in_progress);
			if (data.background) setBackground(data.background);
		};

		// The broadcast below only brings what changes from now on.
		const load = async () => {
			try {
				applyStatus(await readJson(await api.get(route('conversations.avatar-background', { assistant: assistantId, conversation: conversationId }))));
			} catch (error) {
				console.error('[useAvatarBackground] could not load the background', error);
			}
		};
		void load();

		const channelName = `conversation.${conversationId}`;
		const channel = echo.private(channelName);
		channel.listen('.avatar-background.updated', applyStatus);

		return () => {
			cancelled = true;
			channel.stopListening('.avatar-background.updated');
			echo.leave(channelName);
		};
	}, [active, assistantId, conversationId]);

	return { background, inProgress };
}
