import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../utils/api.js';
import { attachReportExport, readReply, sentMessage, storedMessage } from '../utils/chatMessages.js';
import useConversationEvent from './useConversationEvent.js';

const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = 2000;
const TIMEOUT_REASONS = ['timeout', 'execution time', '502', '504'];
const NO_NAMES = [];

const pendingIdOf = (sent) => `pending-${sent.id}`;
const isTimeout = (error) => TIMEOUT_REASONS.some((reason) => error.message?.toLowerCase().includes(reason));

/**
 * A conversation with an assistant, in the chat page and in a world: its
 * messages, and sending one. What the assistant does with a reply comes back
 * through the callbacks: `onPose` and `onEmotion` with the expression,
 * `onReply(text, { voiceMode, ttsInstructions })` with what they say,
 * `onAction` with what they do in the world, and `onResponse` with everything
 * the server sent. A world chat passes its own `sendUrl`, and `getContext` for
 * what the server needs to know about the world at the moment of sending.
 */
export function useConversationChat({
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
	addToast,
}) {
	const [messages, setMessages] = useState([]);
	const [requestedReportExport, setRequestedReportExport] = useState(null);
	const [isSending, setIsSending] = useState(false);
	const [isContinuing, setIsContinuing] = useState(false);
	const [startedAt, setStartedAt] = useState(null);
	const [hasError, setHasError] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [isLoaded, setIsLoaded] = useState(false);
	const [isLoadingMore, setIsLoadingMore] = useState(false);
	const portrait = { portraitType, poseNames, emotionNames };
	const isAvatar = portraitType === 'avatar3d';
	const isLoading = isSending || isContinuing;

	const applyVideoUpdate = (data) => {
		setMessages((current) => current.map((message) => (message.video?.id === data.video.id ? { ...message, video: data.video } : message)));
	};
	useConversationEvent(conversationId, '.video-generation.updated', applyVideoUpdate);

	// The last emotion goes on until the next one, so it is shown again; a pose is struck once, so it isn't.
	const showLoadedMessages = useEffectEvent((data) => {
		const loaded = data.messages.map((message) => storedMessage(message, portrait));
		setMessages(loaded);
		setHasMore(data.has_more);
		setIsLoaded(true);
		const lastEmotion = loaded.findLast((message) => message.role === 'assistant')?.emotion;
		if (lastEmotion) onEmotion?.(lastEmotion);
	});
	const loadLatest = useCallback(
		async () => readJson(await api.get(route('conversations.show', { assistant: assistantId, conversation: conversationId }))),
		[assistantId, conversationId],
	);

	/** The assistant goes on by themself when their subagents finish, and the answer is loaded once it's written. */
	const followContinuation = async ({ status, afterMessageId, failureReason }) => {
		if (status === 'writing') {
			setStartedAt(Date.now());
			setIsContinuing(true);
			return;
		}
		try {
			if (status === 'failed') throw new Error(failureReason);
			const data = await loadLatest();
			const added = data.messages.filter(({ id }) => id > afterMessageId).map((message) => storedMessage(message, portrait));
			setMessages((current) => [...current.filter(({ id }) => !added.some((message) => message.id === id)), ...added]);
			const { emotion, pose } = added.at(-1) ?? {};
			if (emotion) onEmotion?.(emotion);
			if (pose) onPose?.(pose);
			setHasError(false);
		} catch (error) {
			setHasError(true);
			addToast(error.message || 'The answer could not be finished', 'error');
		} finally {
			setIsContinuing(false);
		}
	};
	useConversationEvent(conversationId, '.conversation.continued', (data) => void followContinuation(data));

	const reportLoadError = useEffectEvent((error) => onLoadError(error));

	useEffect(() => {
		if (!assistantId || !conversationId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const data = await loadLatest();
				if (!cancelled) showLoadedMessages(data);
			} catch (error) {
				if (!cancelled) reportLoadError(error);
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [assistantId, conversationId, portraitType, loadLatest]);

	const loadOlderMessages = async (scrollElement) => {
		if (isLoadingMore || !hasMore || messages.length === 0) return;
		setIsLoadingMore(true);
		const previousScrollHeight = scrollElement.scrollHeight;
		try {
			const data = await readJson(await api.get(`${route('conversations.show', { assistant: assistantId, conversation: conversationId })}?before=${messages[0].id}`));
			setMessages((current) => [...data.messages.map((message) => storedMessage(message, portrait)), ...current]);
			setHasMore(data.has_more);
			requestAnimationFrame(() => { scrollElement.scrollTop = scrollElement.scrollHeight - previousScrollHeight; });
		} catch {
			addToast('Failed to load older messages', 'error');
		} finally {
			setIsLoadingMore(false);
		}
	};

	/** Posts a message, again when the server takes too long to answer. Every attempt has the same id, so the server answers it once. */
	const post = async (message, voiceMode) => {
		const requestId = crypto.randomUUID();
		for (let attempt = 1; ; attempt++) {
			try {
				return await readJson(await api.post(sendUrl, { requestId, message, ...(voiceMode && { voice_mode: true }), ...getContext?.() }));
			} catch (error) {
				setHasError(true);
				if (!isTimeout(error) || attempt === MAX_ATTEMPTS) throw error;
				addToast(`Signal interference. Retrying... (${attempt}/${MAX_ATTEMPTS})`, 'error');
				await new Promise((resolve) => { setTimeout(resolve, RETRY_AFTER_MS); });
			}
		}
	};

	/** Puts the sent message as it was kept, and what came back, in the place of the one that was waiting. */
	const settle = (sent, settled, reportExport) => setMessages((current) => attachReportExport([
		...current.filter(({ id }) => id !== sent.id && id !== pendingIdOf(sent)), ...settled,
	], reportExport));

	const showReply = (data, sent, voiceMode) => {
		const { creatorMode } = data;
		if (creatorMode?.notice) addToast(creatorMode.notice, creatorMode.active ? 'success' : 'error');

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
		if (data.audioError) addToast(data.audioError, 'error');
		setHasError(false);
		settle(sent, [kept, ...reply.messages], selectedExport);
		onReply?.(reply.text, { voiceMode, ttsInstructions: data.tts_instructions ?? null });
		if (data.action) onAction?.(data.action, reply.text);
		onResponse?.(data);
	};

	const sendMessage = async (text, { voiceMode = false, image = null } = {}) => {
		const content = text.trim();
		if ((!content && !image) || !isLoaded || isLoading) return;
		const sentAt = Date.now();
		const sent = { id: `temp-${sentAt}`, role: 'user', content, image };
		const isGeneratingImage = content.toLowerCase().startsWith('/create-image ');
		setMessages((current) => [...current, sent, { id: pendingIdOf(sent), role: 'assistant', content: '', loading: true, startedAt: sentAt, generatingImage: isGeneratingImage }]);
		setStartedAt(sentAt);
		setIsSending(true);
		try {
			// The server reads the earlier messages from storage, so only the new one is sent.
			showReply(await post({ content, ...(image && { images: [image.replace(/^data:image\/[^;]+;base64,/, '')] }) }, voiceMode), sent, voiceMode);
		} catch (error) {
			addToast(error.message || 'Connection to The Bridge failed', 'error');
			settle(sent, [sent]);
		} finally {
			setIsSending(false);
		}
	};

	return { messages, requestedReportExport, isLoaded, isLoading, startedAt, hasError, isLoadingMore, sendMessage, loadOlderMessages };
}
