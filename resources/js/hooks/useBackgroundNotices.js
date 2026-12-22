import { useEffect } from 'react';
import echo from '../echo.js';

/** Tells the user, on any page, when a video or an answer made in the background is ready, or a subagent waits for them. */
export default function useBackgroundNotices(userId, addToast, navigate) {
	useEffect(() => {
		if (!userId) return;

		const pathOf = (data) => `/assistants/${data.assistantId}/conversations/${data.conversationId}`;
		const openAction = (data) => ({ label: 'OPEN', onClick: () => navigate(pathOf(data)) });

		const showVideoNotice = (data) => {
			const action = openAction(data);

			if (data.status === 'completed') {
				addToast(`${data.assistantName}'s video is ready`, 'success', { action });
			} else {
				addToast(`${data.assistantName}'s video failed: ${data.failureReason || 'unknown error'}`, 'error', { action });
			}
		};

		const showAnswerNotice = (data) => {
			if (data.status === 'writing' || window.location.pathname === pathOf(data)) return;

			if (data.status === 'done') {
				addToast(`${data.assistantName} has an answer for you`, 'success', { action: openAction(data) });
			} else {
				addToast(`${data.assistantName} could not finish the answer: ${data.failureReason || 'unknown error'}`, 'error', { action: openAction(data) });
			}
		};

		const showPausedNotice = (data) => {
			if (window.location.pathname === pathOf(data)) return;
			addToast(`"${data.title}" needs more ${data.limitReached} to go on`, 'info', { action: openAction(data) });
		};

		const channelName = `user.${userId}`;
		const channel = echo.private(channelName);
		channel.listen('.video-generation.finished', showVideoNotice);
		channel.listen('.conversation.continued', showAnswerNotice);
		channel.listen('.subagent.paused', showPausedNotice);

		return () => {
			channel.stopListening('.video-generation.finished', showVideoNotice);
			channel.stopListening('.conversation.continued', showAnswerNotice);
			channel.stopListening('.subagent.paused', showPausedNotice);
			echo.leave(channelName);
		};
	}, [userId, addToast, navigate]);
}
