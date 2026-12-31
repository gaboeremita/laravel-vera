import { useEffect, useEffectEvent, useState } from 'react';
import { route } from 'ziggy-js';
import type { PortraitType } from '../types/assistants.ts';
import type { ChatMessage, ChatVideo, ContinuationStatus, ReportExport } from '../types/chat.ts';
import type { ResidentAction } from '../types/world.ts';
import { api, readJson } from '../utils/api.ts';
import { attachReportExport, readReply, sentMessage, storedMessage } from '../utils/chatMessages.ts';
import type { ChatReply, StoredMessage } from '../utils/chatMessages.ts';
import { failureReason } from '../utils/reportChange.ts';
import useConversationEvent from './useConversationEvent.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

interface MessagePage {
	messages: StoredMessage[];
	has_more: boolean;
}

interface Continuation {
	status: ContinuationStatus;
	afterMessageId: number | null;
	failureReason: string | null;
}

interface SpokenReply {
	voiceMode: boolean;
	ttsInstructions: string | null;
}

interface NewMessage {
	content: string;
	images?: string[];
}

interface SendOptions {
	voiceMode?: boolean;
	image?: string | null;
}

interface ConversationChatOptions<Reply extends ChatReply> {
	assistantId: number | string;
	conversationId: number | string | null | undefined;
	sendUrl?: string | null;
	getContext?: () => object;
	portraitType: PortraitType;
	poseNames?: string[];
	emotionNames?: string[];
	onPose?: (pose: string) => void;
	onEmotion?: (emotion: string | null) => void;
	onReply?: (text: string, spoken: SpokenReply) => void;
	onAction?: (action: ResidentAction, text: string) => void;
	onResponse?: (reply: Reply) => void;
	onLoadError: (error: unknown) => void;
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

const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 2000;
const TIMEOUT_REASONS = ['timeout', 'execution time', '502', '504'];
const NO_NAMES: string[] = [];

const pendingIdOf = (sent: ChatMessage) => `pending-${sent.id}`;
const isTimeout = (error: unknown) => TIMEOUT_REASONS.some((reason) => failureReason(error, '').toLowerCase().includes(reason));
const loadPage = async (url: string) => readJson<MessagePage>(await api.get(url));

/**
 * A conversation with an assistant, in the chat page and in a world: its
 * messages, and sending one. What the assistant does with a reply comes back
 * through the callbacks: `onPose` and `onEmotion` with the expression,
 * `onReply(text, { voiceMode, ttsInstructions })` with what they say,
 * `onAction` with what they do in the world, and `onResponse` with everything
 * the server sent. A world chat passes its own `sendUrl`, and `getContext` for
 * what the server needs to know about the world at the moment of sending.
 */
export function useConversationChat<Reply extends ChatReply = ChatReply>({
	assistantId,
	conversationId,
	sendUrl = conversationId ? route('conversations.sendMessage', { assistant: assistantId, conversation: conversationId }) : null,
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
	const [messages, setMessages] = useState<ChatMessage[]>([]);
	const [requestedReportExport, setRequestedReportExport] = useState<ReportExport | null>(null);
	const [isSending, setIsSending] = useState(false);
	const [isContinuing, setIsContinuing] = useState(false);
	const [startedAt, setStartedAt] = useState<number | null>(null);
	const [hasError, setHasError] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [isLoaded, setIsLoaded] = useState(false);
	const [isLoadingMore, setIsLoadingMore] = useState(false);
	const portrait = { portraitType, poseNames, emotionNames };
	const isAvatar = portraitType === 'avatar3d';
	const isLoading = isSending || isContinuing;
	const messagesUrl = assistantId && conversationId ? route('conversations.show', { assistant: assistantId, conversation: conversationId }) : null;

	const applyVideoUpdate = (data: { video: ChatVideo }) => {
		setMessages((current) => current.map((message) => (message.video?.id === data.video.id ? { ...message, video: data.video } : message)));
	};
	useConversationEvent(conversationId, '.video-generation.updated', applyVideoUpdate);

	// The last emotion goes on until the next one, so it is shown again; a pose is struck once, so it isn't.
	const showLoadedMessages = useEffectEvent((data: MessagePage) => {
		const loaded = data.messages.map((message) => storedMessage(message, portrait));
		setMessages(loaded);
		setHasMore(data.has_more);
		setIsLoaded(true);
		const lastEmotion = loaded.findLast((message) => message.role === 'assistant')?.emotion;
		if (lastEmotion) onEmotion?.(lastEmotion);
	});

	/** The assistant goes on by themself when their subagents finish, and the answer is loaded once it's written. */
	const followContinuation = async ({ status, afterMessageId, failureReason: reason }: Continuation) => {
		if (status === 'writing') {
			setStartedAt(Date.now());
			setIsContinuing(true);
			return;
		}
		if (!messagesUrl) return;
		try {
			if (status === 'failed') throw new Error(reason ?? '');
			const data = await loadPage(messagesUrl);
			const added = data.messages.filter(({ id }) => Number(id) > (afterMessageId ?? 0)).map((message) => storedMessage(message, portrait));
			setMessages((current) => [...current.filter(({ id }) => !added.some((message) => message.id === id)), ...added]);
			const { emotion, pose } = added.at(-1) ?? {};
			if (emotion) onEmotion?.(emotion);
			if (pose) onPose?.(pose);
			setHasError(false);
		} catch (error) {
			setHasError(true);
			dispatch(toastShown(failureReason(error, 'The answer could not be finished'), 'error'));
		} finally {
			setIsContinuing(false);
		}
	};
	useConversationEvent(conversationId, '.conversation.continued', (data: Continuation) => void followContinuation(data));

	const reportLoadError = useEffectEvent((error: unknown) => onLoadError(error));

	useEffect(() => {
		if (!messagesUrl) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const data = await loadPage(messagesUrl);
				if (!cancelled) showLoadedMessages(data);
			} catch (error) {
				if (!cancelled) reportLoadError(error);
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [messagesUrl, portraitType]);

	const loadOlderMessages = async (scrollElement: HTMLElement) => {
		const [oldest] = messages;
		if (isLoadingMore || !hasMore || !oldest || !messagesUrl) return;
		setIsLoadingMore(true);
		const previousScrollHeight = scrollElement.scrollHeight;
		try {
			const data = await loadPage(`${messagesUrl}?before=${oldest.id}`);
			setMessages((current) => [...data.messages.map((message) => storedMessage(message, portrait)), ...current]);
			setHasMore(data.has_more);
			requestAnimationFrame(() => { scrollElement.scrollTop = scrollElement.scrollHeight - previousScrollHeight; });
		} catch {
			dispatch(toastShown('Failed to load older messages', 'error'));
		} finally {
			setIsLoadingMore(false);
		}
	};

	/** Posts a message, again when the server takes too long to answer. Every attempt has the same id, so the server answers it once. */
	const post = async (url: string, message: NewMessage, voiceMode: boolean) => {
		const requestId = crypto.randomUUID();
		for (let attempt = 1; ; attempt++) {
			try {
				return await readJson<Reply>(await api.post(url, { requestId, message, ...(voiceMode && { voice_mode: true }), ...getContext?.() }));
			} catch (error) {
				setHasError(true);
				if (!isTimeout(error) || attempt === MAX_ATTEMPTS) throw error;
				dispatch(toastShown(`Signal interference. Retrying... (${attempt}/${MAX_ATTEMPTS})`, 'error'));
				await new Promise((resolve) => { setTimeout(resolve, RETRY_AFTER_MS); });
			}
		}
	};

	/** Puts the sent message as it was kept, and what came back, in the place of the one that was waiting. */
	const settle = (sent: ChatMessage, settled: ChatMessage[], reportExport?: ReportExport | null) => setMessages((current) => attachReportExport([
		...current.filter(({ id }) => id !== sent.id && id !== pendingIdOf(sent)), ...settled,
	], reportExport));

	const showReply = (data: Reply, sent: ChatMessage, voiceMode: boolean) => {
		const { creatorMode } = data;
		if (creatorMode?.notice) dispatch(toastShown(creatorMode.notice, creatorMode.active ? 'success' : 'error'));

		const kept = sentMessage(sent, data);
		const selectedExport = data.reportExport?.reportMessageId && data.reportExport.reportMessageId !== data.assistantMessageId ? data.reportExport : null;
		setRequestedReportExport(selectedExport);
		if (data.content === null) {
			settle(sent, data.userContent ? [kept] : [], selectedExport);
			onResponse?.(data);
			return;
		}

		const reply = readReply(data, portrait, `temp-${Date.now()}`);
		if (!isAvatar) onEmotion?.(reply.emotion);
		else if (reply.pose) onPose?.(reply.pose);
		if (data.audioError) dispatch(toastShown(data.audioError, 'error'));
		setHasError(false);
		settle(sent, [kept, ...reply.messages], selectedExport);
		onReply?.(reply.text, { voiceMode, ttsInstructions: data.tts_instructions ?? null });
		if (data.action) onAction?.(data.action, reply.text);
		onResponse?.(data);
	};

	const sendMessage = async (text: string, { voiceMode = false, image = null }: SendOptions = {}) => {
		const content = text.trim();
		if ((!content && !image) || !isLoaded || isLoading || !sendUrl) return;
		const sentAt = Date.now();
		const sent: ChatMessage = { id: `temp-${sentAt}`, role: 'user', content, image };
		const isGeneratingImage = content.toLowerCase().startsWith('/create-image ');
		setMessages((current) => [...current, sent, { id: pendingIdOf(sent), role: 'assistant', content: '', loading: true, startedAt: sentAt, generatingImage: isGeneratingImage }]);
		setStartedAt(sentAt);
		setIsSending(true);
		try {
			// The server reads the earlier messages from storage, so only the new one is sent.
			showReply(await post(sendUrl, { content, ...(image && { images: [image.replace(/^data:image\/[^;]+;base64,/, '')] }) }, voiceMode), sent, voiceMode);
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Connection to The Bridge failed'), 'error'));
			settle(sent, [sent]);
		} finally {
			setIsSending(false);
		}
	};

	return { messages, requestedReportExport, isLoaded, isLoading, startedAt, hasError, isLoadingMore, sendMessage, loadOlderMessages };
}
