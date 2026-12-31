import { useEffect } from 'react';
import echo from '../echo.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';
import type { ContinuationStatus, RunLimit } from '../types/chat.ts';

interface ConversationNotice {
	conversationId: number;
	assistantId: number;
}

interface VideoNotice extends ConversationNotice {
	assistantName: string;
	status: 'completed' | 'failed';
	failureReason: string | null;
}

interface AnswerNotice extends ConversationNotice {
	assistantName: string;
	status: ContinuationStatus;
	failureReason: string | null;
}

interface PausedNotice extends ConversationNotice {
	title: string;
	limitReached: RunLimit;
}

/** Tells the user, on any page, when a video or an answer made in the background is ready, or a subagent waits for them. */
export default function useBackgroundNotices(userId: number | null | undefined): void {
	const dispatch = useAppDispatch();

	useEffect(() => {
		if (!userId) return;

		const pathOf = (data: ConversationNotice) => `/assistants/${data.assistantId}/conversations/${data.conversationId}`;
		const openAction = (data: ConversationNotice) => ({ label: 'OPEN', path: pathOf(data) });

		const showVideoNotice = (data: VideoNotice) => {
			const action = openAction(data);

			if (data.status === 'completed') {
				dispatch(toastShown(`${data.assistantName}'s video is ready`, 'success', { action }));
			} else {
				dispatch(toastShown(`${data.assistantName}'s video failed: ${data.failureReason || 'unknown error'}`, 'error', { action }));
			}
		};

		const showAnswerNotice = (data: AnswerNotice) => {
			if (data.status === 'writing' || window.location.pathname === pathOf(data)) return;

			if (data.status === 'done') {
				dispatch(toastShown(`${data.assistantName} has an answer for you`, 'success', { action: openAction(data) }));
			} else {
				dispatch(toastShown(`${data.assistantName} could not finish the answer: ${data.failureReason || 'unknown error'}`, 'error', { action: openAction(data) }));
			}
		};

		const showPausedNotice = (data: PausedNotice) => {
			if (window.location.pathname === pathOf(data)) return;
			dispatch(toastShown(`"${data.title}" needs more ${data.limitReached} to go on`, 'info', { action: openAction(data) }));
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
	}, [userId, dispatch]);
}
