import { parseEmotionFromResponse, parsePoseFromResponse } from './parsers.js';

const SIGNAL_LOST = '...signal lost. Try again.';

/**
 * How the assistant looks while saying something, and what they say without
 * the tags that name it. An avatar strikes a pose, any other portrait shows
 * an emotion.
 */
function readTags(content, { portraitType, poseNames, emotionNames }) {
	if (portraitType === 'avatar3d') return { emotion: null, ...parsePoseFromResponse(content, poseNames) };
	const { emotion, text } = parseEmotionFromResponse(content, emotionNames);
	return { pose: null, emotion, text };
}

/** A stored message as the chat shows it. */
export function storedMessage({ id, role, content, thinking, image_url: image, video = null, tool_calls: toolCalls = null, usage = null, limit_reached: limitReached = null, isReport, reportExport }, portrait) {
	if (role !== 'assistant') return { id, role, content, thinking, image, video };
	const { text, emotion, pose } = readTags(content, portrait);
	return { id, role, content: text, thinking, toolCalls, usage, limitReached, image, video, emotion, pose, ...(isReport && { isReport, reportExport }) };
}

/** The server sends the expression on its own, except with replies whose tags are still in the text. */
function readExpression(data, portrait) {
	const content = data.content || (data.image_url || data.video ? '' : SIGNAL_LOST);
	const isParsed = data.emotion !== undefined || data.intimate !== undefined || data.pose !== undefined;
	if (!isParsed) return readTags(content, portrait);
	return { emotion: data.emotion ?? (data.intimate ? 'seduced' : 'default'), pose: data.pose ?? null, text: content };
}

/**
 * The server's answer to a message: the messages to add to the chat, which
 * are the pictures and videos its tools made and then the reply itself, and
 * the expression that goes with it. Their ids start with `id`.
 */
export function readReply(data, portrait, id) {
	const { text, ...expression } = readExpression(data, portrait);
	const results = (data.tool_calls ?? []).map((call) => call.result ?? {});
	const images = results.filter((result) => result.image_url)
		.map((result, index) => ({ id: `${id}-image-${index}`, role: 'assistant', content: '', image: result.image_url }));
	const videos = results.filter((result) => result.video_id)
		.map(({ video_id: videoId, enhanced_prompt: prompt }, index) => ({
			id: `${id}-video-${index}`,
			role: 'assistant',
			content: '',
			thinking: prompt || null,
			video: { id: videoId, status: 'queued', url: null, prompt: prompt || '', failure_reason: null },
		}));
	const reply = {
		id: data.assistantMessageId ?? `${id}-reply`,
		role: 'assistant',
		...(data.assistantMessageId && { isReport: true, reportExport: data.reportExport?.reportMessageId === data.assistantMessageId ? data.reportExport : null }),
		content: text,
		thinking: data.thinking || null,
		image: data.image_url ?? null,
		video: data.video ?? null,
		systemPrompt: data.system_prompt || null,
		usage: data.usage || null,
		ttsInstructions: data.tts_instructions ?? null,
		toolCalls: data.tool_calls || null,
		limitReached: data.limit_reached ?? null,
		audioBase64: data.audioBase64 || null,
		audioContentType: data.audioContentType || null,
		missingTerms: data.missingTerms?.length > 0 ? data.missingTerms : null,
	};
	return { ...expression, text, messages: [...images, ...videos, reply] };
}

/**
 * The user's message as the server kept it: without a creator password typed
 * in it, and with the terms it found missing underlined.
 */
export function sentMessage(message, { userContent, missingTerms, userMessageId }) {
	return {
		...message,
		content: userContent ?? message.content,
		...(userMessageId && { id: userMessageId }),
		...(missingTerms?.length > 0 && { underlines: missingTerms.flatMap((term) => term.ranges) }),
	};
}

/** Updates the report a later PDF request selected, when that report is already loaded. */
export function attachReportExport(messages, reportExport) {
	if (!reportExport?.reportMessageId) return messages;
	return messages.map((message) => (message.id === reportExport.reportMessageId ? { ...message, reportExport } : message));
}
