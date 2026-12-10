import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { route } from 'ziggy-js';
import { api } from '../utils/api.js';
import { parseEmotionFromResponse, parsePoseFromResponse } from '../utils/parsers.js';
import useConversationVideos from './useConversationVideos.js';

function mapMessage(msg, portraitType, poseNames, emotionNames) {
	if (msg.role !== 'assistant') {
		return { id: msg.id, role: msg.role, content: msg.content, thinking: msg.thinking, image: msg.image_url, video: msg.video ?? null };
	}

	if (portraitType === 'avatar3d') {
		const { text } = parsePoseFromResponse(msg.content, poseNames);
		return { id: msg.id, role: msg.role, content: text, thinking: msg.thinking, toolCalls: msg.tool_calls ?? null, image: msg.image_url, video: msg.video ?? null };
	}

	const { emotion, text } = parseEmotionFromResponse(msg.content, emotionNames);
	return { id: msg.id, role: msg.role, content: text, thinking: msg.thinking, toolCalls: msg.tool_calls ?? null, image: msg.image_url, video: msg.video ?? null, emotion };
}

/**
 * Shared conversation-loading and send-message logic behind both a normal
 * 1:1 chat (ChatPage) and in-world resident chat (WorldChat). Owns no input
 * field state — callers pass the text to send explicitly — so a draft/voice
 * transcription UI on top is entirely the caller's concern. A world chat passes
 * its own sendUrl.
 */
export function useConversationChat({
	assistantId,
	conversationId,
	sendUrl = conversationId ? route('conversations.sendMessage', { assistant: assistantId, conversation: conversationId }) : null,
	portraitType,
	poseNames = [],
	emotionNames = [],
	onPoseChange,
	onEmotionChange,
	onVoiceReply,
	onAction,
	onResponse,
	onLoadError,
	addToast,
	fetchEmotions,
	unlocked,
	extraParams = {},
}) {
	const [messages, setMessages] = useState([]);
	const [isLoading, setIsLoading] = useState(false);
	const [hasError, setHasError] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [isLoadingMore, setIsLoadingMore] = useState(false);

	const applyVideoUpdate = useCallback((data) => {
		setMessages((prev) => prev.map((m) => (m.video?.id === data.video.id ? { ...m, video: data.video } : m)));
	}, []);
	useConversationVideos(conversationId, applyVideoUpdate);

	const showLoadedMessages = useEffectEvent((data) => {
		let lastEmotion = null;

		// Poses are one-off triggers, not an ongoing state, so history
		// isn't replayed into the current pose the way the last emotion
		// is — reopening a conversation just starts the avatar idle.
		const mapped = data.messages.map((msg) => {
			const result = mapMessage(msg, portraitType, poseNames, emotionNames);
			if (msg.role === 'assistant' && portraitType !== 'avatar3d') lastEmotion = result.emotion;
			return result;
		});

		setMessages(mapped);
		setHasMore(data.has_more);
		if (lastEmotion) onEmotionChange?.(lastEmotion);
	});
	const reportLoadError = useEffectEvent((error) => onLoadError?.(error));

	useEffect(() => {
		if (!assistantId || !conversationId) return;
		let cancelled = false;

		const loadMessages = async () => {
			try {
				const res = await api.get(route('conversations.show', { assistant: assistantId, conversation: conversationId }));
				if (!res.ok) throw new Error('Conversation unavailable');

				const data = await res.json();
				if (cancelled) return;
				showLoadedMessages(data);
			} catch (error) {
				if (!cancelled) reportLoadError(error);
			}
		};

		loadMessages();
	}, [assistantId, conversationId, portraitType]);

	const loadOlderMessages = useCallback(async (scrollElement) => {
		if (isLoadingMore || !hasMore || messages.length === 0) return;

		const oldestId = messages[0].id;
		if (!oldestId) return;

		setIsLoadingMore(true);
		const previousScrollHeight = scrollElement?.scrollHeight ?? 0;

		try {
			const url = route('conversations.show', { assistant: assistantId, conversation: conversationId }) + `?before=${oldestId}`;
			const res = await api.get(url);
			if (!res.ok) return;

			const data = await res.json();
			const mapped = data.messages.map((msg) => mapMessage(msg, portraitType, poseNames, emotionNames));

			setMessages((prev) => [...mapped, ...prev]);
			setHasMore(data.has_more);

			requestAnimationFrame(() => {
				if (scrollElement) scrollElement.scrollTop = scrollElement.scrollHeight - previousScrollHeight;
			});
		} catch {
			addToast?.('Failed to load older messages', 'error');
		} finally {
			setIsLoadingMore(false);
		}
	}, [isLoadingMore, hasMore, messages, assistantId, conversationId, portraitType, poseNames, emotionNames, addToast]);

	const sendMessage = useCallback(async (text, { voiceMode = false, image = null } = {}) => {
		const trimmed = (text || '').trim();
		if ((!trimmed && !image) || isLoading) return;

		const isImageGen = trimmed.toLowerCase().startsWith('/create-image ');

		const userMsg = { id: `temp-${Date.now()}`, role: 'user', content: trimmed, image: image || null };
		const updatedMessages = [...messages, userMsg];
		setMessages([...updatedMessages, { id: `pending-${userMsg.id}`, role: 'assistant', content: '', loading: true, generatingImage: isImageGen }]);
		setIsLoading(true);

		// The server reads the earlier messages from storage, so only the new one is sent.
		const apiMessage = { content: trimmed };
		if (image && image.startsWith('data:')) {
			apiMessage.images = [image.replace(/^data:image\/\w+;base64,/, '')];
		}

		const maxRetries = 3;
		let lastError = null;

		for (let attempt = 1; attempt <= maxRetries; attempt++) {
			try {
				const response = await api.post(sendUrl, {
					message: apiMessage,
					...(voiceMode ? { voice_mode: true } : {}),
					...extraParams,
				});

				if (!response.ok) {
					const errorData = await response.json().catch(() => ({}));
					throw new Error(errorData.message || 'Request failed');
				}

				const data = await response.json();

				// The server removes a creator password from the message before storing it, so the local copy is swapped for the stored one.
				const sent = data.userContent === undefined ? updatedMessages : updatedMessages.map((m) => (m.id === userMsg.id ? { ...m, content: data.userContent } : m));
				if (data.creatorMode?.notice) {
					addToast?.(data.creatorMode.notice, data.creatorMode.active ? 'success' : 'error');
					if (data.creatorMode.active) fetchEmotions?.(assistantId);
				}

				if (data.content === null) {
					setMessages(data.userContent ? sent : messages);
					setIsLoading(false);
					onResponse?.(data);
					return;
				}

				if (data.image_url || data.video) {
					if (data.intimate !== unlocked) fetchEmotions?.(assistantId);

					if (portraitType === 'avatar3d') {
						if (data.pose) onPoseChange?.({ name: data.pose, triggerId: Date.now() });
					} else {
						onEmotionChange?.(data.emotion || (data.intimate ? 'seduced' : 'default'));
					}

					setHasError(false);
					setMessages([...sent, { id: `temp-${Date.now()}-reply`, role: 'assistant', content: data.content || '', thinking: data.thinking || null, image: data.image_url ?? null, video: data.video ?? null }]);
					setIsLoading(false);
					return;
				}

				const rawReply = data.content || (portraitType === 'avatar3d' ? '[pose: default]\n...signal lost. Try again.' : '[emotion: default]\n...signal lost. Try again.');
				const thinking = data.thinking || null;

				// The API now extracts identified response metadata server-side. Keep
				// the client parsers as a compatibility path for older saved messages
				// and responses that predate the identified-tag contract.
				const hasServerParsedTags = data.emotion !== undefined || data.intimate !== undefined || data.pose !== undefined;
				let emotion = data.emotion ?? 'default';
				let intimate = data.intimate ?? false;
				let pose = data.pose ?? null;
				let cleanText = rawReply;

				if (!hasServerParsedTags) {
					if (portraitType === 'avatar3d') {
						({ pose, text: cleanText } = parsePoseFromResponse(rawReply, poseNames));
					} else {
						({ emotion, intimate, text: cleanText } = parseEmotionFromResponse(rawReply, emotionNames));
					}
				}

				const ttsInstructions = data.tts_instructions ?? null;

				if (intimate !== unlocked) fetchEmotions?.(assistantId);

				const generatedImageMessages = (data.tool_calls || [])
					.filter((call) => call.result?.image_url)
					.map((call, index) => ({ id: `temp-${Date.now()}-image-${index}`, role: 'assistant', content: '', image: call.result.image_url }));

				const startedVideoMessages = (data.tool_calls || [])
					.filter((call) => call.result?.video_id)
					.map((call, index) => ({
						id: `temp-${Date.now()}-video-${index}`,
						role: 'assistant',
						content: '',
						thinking: call.result.enhanced_prompt || null,
						video: { id: call.result.video_id, status: 'queued', url: null, prompt: call.result.enhanced_prompt || '', failure_reason: null },
					}));

				if (portraitType === 'avatar3d') {
					if (pose) onPoseChange?.({ name: pose, triggerId: Date.now() });
				} else {
					onEmotionChange?.(emotion);
				}

				if (data.audioError) addToast?.(data.audioError, 'error');

				const missingTerms = data.missingTerms?.length > 0 ? data.missingTerms : null;
				const sentWithUnderlines = missingTerms ? sent.map((m) => (m.id === userMsg.id ? { ...m, underlines: missingTerms.flatMap((term) => term.ranges) } : m)) : sent;

				setHasError(false);
				setMessages([...sentWithUnderlines, ...generatedImageMessages, ...startedVideoMessages, { id: `temp-${Date.now()}-reply`, role: 'assistant', content: cleanText, thinking, systemPrompt: data.system_prompt || null, usage: data.usage || null, ttsInstructions, toolCalls: data.tool_calls || null, audioBase64: data.audioBase64 || null, audioContentType: data.audioContentType || null, missingTerms }]);
				setIsLoading(false);
				if (voiceMode) onVoiceReply?.(cleanText, ttsInstructions);
				if (data.action) onAction?.(data.action, cleanText);
				onResponse?.(data);
				return;
			} catch (error) {
				lastError = error;
				setHasError(true);

				const msg = error.message?.toLowerCase() || '';
				const isTimeout = msg.includes('timeout') || msg.includes('execution time') || msg.includes('502') || msg.includes('504');

				if (isTimeout && attempt < maxRetries) {
					addToast?.(`Signal interference. Retrying... (${attempt}/${maxRetries})`, 'error');
					await new Promise((r) => setTimeout(r, 2000));
					continue;
				}
				break;
			}
		}

		addToast?.(lastError?.message || 'Connection to The Bridge failed', 'error');
		setMessages([...updatedMessages]);
		setIsLoading(false);
	}, [messages, isLoading, assistantId, sendUrl, portraitType, poseNames, emotionNames, unlocked, extraParams, fetchEmotions, onPoseChange, onEmotionChange, onVoiceReply, onAction, onResponse, addToast]);

	return { messages, setMessages, isLoading, hasError, hasMore, isLoadingMore, sendMessage, loadOlderMessages };
}
