import { skipToken } from '@reduxjs/toolkit/query/react';
import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { PortraitType } from '../types/assistants.ts';
import type { ChatMessage, ChatVideo, ContinuationStatus, ReportExport } from '../types/chat.ts';
import type { ResidentAction } from '../types/world.ts';
import { readReply, sentMessage, storedMessage } from '../utils/chatMessages.ts';
import type { ChatReply } from '../utils/chatMessages.ts';
import { useAppDispatch, useAppSelector } from '../store/hooks.ts';
import { messagesAdded, messagesApi, olderMessagesRead, replySettled, sendMessage as postMessage, useLazyMessagePageQuery, useMessagesQuery } from '../store/messages.ts';
import type { ResidentOfSession } from '../store/world/sessions.ts';
import { toastShown } from '../store/toasts.ts';
import { messageSent } from '../store/waitingMessages.ts';
import useConversationEvent from './useConversationEvent.ts';
import useFreshAnswer from './useFreshAnswer.ts';

interface Continuation {
	status: ContinuationStatus;
	afterMessageId: number | null;
	failureReason: string | null;
}

interface SpokenReply {
	voiceMode: boolean;
	ttsInstructions: string | null;
}

interface SendOptions {
	voiceMode?: boolean;
	image?: string | null;
}

interface ConversationChatOptions<Reply extends ChatReply> {
	assistantId: number;
	conversationId: number | null;
	resident?: ResidentOfSession;
	getContext?: () => object;
	portraitType: PortraitType;
	poseNames?: string[];
	emotionNames?: string[];
	onPose?: (pose: string) => void;
	onEmotion?: (emotion: string | null) => void;
	onReply?: (text: string, spoken: SpokenReply) => void;
	onAction?: (action: ResidentAction, text: string) => void;
	onResponse?: (reply: Reply) => void;
	onLoadError: () => void;
}

interface ConversationChat {
	messages: ChatMessage[];
	requestedReportExport: ReportExport | null;
	isLoaded: boolean;
	isLoading: boolean;
	startedAt: number | null;
	hasError: boolean;
	isLoadingMore: boolean;
	sendMessage: (text: string, options?: SendOptions) => Promise<void>;
	loadOlderMessages: (scrollElement: HTMLElement) => Promise<void>;
}

const CONTINUATION_FAILURE = 'The answer could not be finished';
const NO_NAMES: string[] = [];
const NOTHING_READ = { stored: [], added: [], hasMore: false };

/**
 * A conversation with an assistant, in the chat page and in a world: its
 * messages, and sending one. What the assistant does with a reply comes back
 * through the callbacks: `onPose` and `onEmotion` with the expression,
 * `onReply(text, { voiceMode, ttsInstructions })` with what they say,
 * `onAction` with what they do in the world, and `onResponse` with everything
 * the server sent. A world chat passes the `resident` it is with, and
 * `getContext` for what the server needs to know about the world at the moment
 * of sending. `poseNames` and `emotionNames` keep their identity between
 * renders, because every message is read with them.
 */
export function useConversationChat<Reply extends ChatReply = ChatReply>({
	assistantId,
	conversationId,
	resident,
	getContext,
	portraitType,
	poseNames = NO_NAMES,
	emotionNames = NO_NAMES,
	onPose,
	onEmotion,
	onReply,
	onAction,
	onResponse,
	onLoadError,
}: ConversationChatOptions<Reply>): ConversationChat {
	const dispatch = useAppDispatch();
	const conversation = conversationId === null ? null : { assistantId, conversationId };
	const query = useMessagesQuery(conversation ?? skipToken);
	const { currentData: { stored: storedMessages, added, hasMore } = NOTHING_READ, fulfilledTimeStamp: readAt = 0 } = query;
	const { isLoading: isReading, hasFailed } = useFreshAnswer(query);
	const isLoaded = !isReading && !hasFailed;
	const waiting = useAppSelector((state) => (conversationId === null ? undefined : state.waitingMessages[conversationId]));
	const [readOlderPage, { isFetching: isLoadingMore }] = useLazyMessagePageQuery();
	const [readNewestPage] = useLazyMessagePageQuery();
	const [requestedReportExport, setRequestedReportExport] = useState<ReportExport | null>(null);
	const [continuedAt, setContinuedAt] = useState<number | null>(null);
	const [hasError, setHasError] = useState(false);
	const portrait = useMemo(() => ({ portraitType, poseNames, emotionNames }), [portraitType, poseNames, emotionNames]);
	const isAvatar = portraitType === 'avatar3d';
	const startedAt = waiting?.sentAt ?? continuedAt;
	const isLoading = startedAt !== null;

	const stored = useMemo(() => storedMessages.map((message) => storedMessage(message, portrait)), [storedMessages, portrait]);
	const messages = useMemo(() => {
		if (!waiting) return [...stored, ...added];
		const { message, sentAt } = waiting;
		const isGeneratingImage = message.content.toLowerCase().startsWith('/create-image ');
		const pending: ChatMessage = { id: `pending-${message.id}`, role: 'assistant', content: '', loading: true, startedAt: sentAt, generatingImage: isGeneratingImage };
		// A conversation read after the message was sent has the server's copy of it.
		return [...stored, ...added, ...(readAt > sentAt ? [] : [message]), pending];
	}, [stored, added, waiting, readAt]);

	useConversationEvent<{ video: ChatVideo }>(conversationId, '.video-generation.updated', ({ video }) => {
		if (!conversation) return;
		dispatch(messagesApi.util.updateQueryData('messages', conversation, (shown) => {
			[...shown.stored, ...shown.added].forEach((message) => { if (message.video?.id === video.id) message.video = video; });
		}));
	});

	// The last emotion goes on until the next one, so it is shown again; a pose is struck once, so it isn't.
	const showLastEmotion = useEffectEvent(() => {
		const emotion = stored.findLast((message) => message.role === 'assistant')?.emotion;
		if (emotion) onEmotion?.(emotion);
	});
	useEffect(() => {
		if (isLoaded) showLastEmotion();
	}, [isLoaded, portraitType]);

	const reportLoadError = useEffectEvent(onLoadError);
	useEffect(() => {
		if (hasFailed) reportLoadError();
	}, [hasFailed]);

	const showContinuation = async (afterMessageId: number | null) => {
		if (!conversation) return;
		const { data: newest } = await readNewestPage({ ...conversation, failure: CONTINUATION_FAILURE });
		setHasError(!newest);
		if (!newest) return;
		const continued = newest.messages.filter(({ id }) => Number(id) > (afterMessageId ?? 0)).map((message) => storedMessage(message, portrait));
		dispatch(messagesAdded(conversation, continued));
		const { emotion, pose } = continued.at(-1) ?? {};
		if (emotion) onEmotion?.(emotion);
		if (pose) onPose?.(pose);
	};

	/** The assistant goes on by themself when their subagents finish, and the answer is loaded once it's written. */
	const followContinuation = async ({ status, afterMessageId, failureReason }: Continuation) => {
		if (status === 'writing') {
			setContinuedAt(Date.now());
			return;
		}
		if (status === 'done') {
			await showContinuation(afterMessageId);
		} else {
			setHasError(true);
			dispatch(toastShown(failureReason || CONTINUATION_FAILURE));
		}
		setContinuedAt(null);
	};
	useConversationEvent<Continuation>(conversationId, '.conversation.continued', (continuation) => void followContinuation(continuation));

	const loadOlderMessages = async (scrollElement: HTMLElement) => {
		const [oldest] = storedMessages;
		if (!conversation || !isLoaded || isLoadingMore || !hasMore || !oldest) return;
		const previousScrollHeight = scrollElement.scrollHeight;
		const { data: older } = await readOlderPage({ ...conversation, before: oldest.id, failure: 'Failed to load older messages' });
		if (!older) return;
		dispatch(olderMessagesRead(conversation, older));
		requestAnimationFrame(() => { scrollElement.scrollTop = scrollElement.scrollHeight - previousScrollHeight; });
	};

	/** The messages a reply adds to the chat, after the sent one as it was kept. What the assistant does with it goes to the callbacks. */
	const showReply = (data: Reply, voiceMode: boolean) => {
		const { creatorMode, content, audioError, action, tts_instructions: ttsInstructions } = data;
		if (creatorMode?.notice) dispatch(toastShown(creatorMode.notice, creatorMode.active ? 'success' : 'error'));
		if (content === null) {
			onResponse?.(data);
			return [];
		}

		const reply = readReply(data, portrait, `temp-${Date.now()}`);
		if (!isAvatar) onEmotion?.(reply.emotion);
		else if (reply.pose) onPose?.(reply.pose);
		if (audioError) dispatch(toastShown(audioError));
		setHasError(false);
		onReply?.(reply.text, { voiceMode, ttsInstructions });
		if (action) onAction?.(action, reply.text);
		onResponse?.(data);
		return reply.messages;
	};

	const sendMessage = async (text: string, { voiceMode = false, image = null }: SendOptions = {}) => {
		const content = text.trim();
		if (!conversation || (!content && !image) || !isLoaded || isLoading) return;
		const sentAt = Date.now();
		const sent: ChatMessage = { id: `temp-${sentAt}`, role: 'user', content, image };
		dispatch(messageSent({ conversationId: conversation.conversationId, message: sent, sentAt }));
		// The server reads the earlier messages from storage, so only the new one is sent.
		const data = await dispatch(postMessage({
			...conversation,
			message: { content, ...(image && { images: [image.replace(/^data:image\/[^;]+;base64,/, '')] }) },
			voiceMode,
			resident,
			context: getContext?.(),
		}));
		if (!data) {
			setHasError(true);
			await dispatch(replySettled(conversation, { sentAt, added: [sent] }));
			return;
		}

		const { reportExport = null } = data;
		const selectedExport = reportExport?.reportMessageId && reportExport.reportMessageId !== data.assistantMessageId ? reportExport : null;
		setRequestedReportExport(selectedExport);
		const isKept = data.content !== null || !!data.userContent;
		await dispatch(replySettled(conversation, {
			sentAt,
			added: [...(isKept ? [sentMessage(sent, data)] : []), ...showReply(data as Reply, voiceMode)],
			reportExport: selectedExport,
		}));
	};

	return { messages, requestedReportExport, isLoaded, isLoading, startedAt, hasError, isLoadingMore, sendMessage, loadOlderMessages };
}
