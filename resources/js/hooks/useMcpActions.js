import { useCallback, useEffect, useRef, useState } from 'react';
import { answerMcpAction, loadMcpActions, mcpActionKey, requestedMcpActions } from '../utils/mcpActions.js';

/**
 * What the assistant asked MCP servers to do in these messages, and the user's
 * answers. `onAnswered(line)` gets the line that tells the assistant how it went.
 */
export default function useMcpActions({ assistantId, messages, onAnswered, addToast }) {
	const [actions, setActions] = useState({});
	const [answeringKey, setAnsweringKey] = useState(null);
	const askedFor = useRef(new Set());

	const load = useCallback(async (requested) => {
		const loaded = await loadMcpActions(assistantId, requested);
		setActions((current) => ({ ...current, ...loaded }));
	}, [assistantId]);

	useEffect(() => {
		const unread = messages.flatMap(({ toolCalls }) => requestedMcpActions(toolCalls)).filter((request) => !askedFor.current.has(mcpActionKey(request)));
		if (unread.length === 0) return;
		unread.forEach((request) => askedFor.current.add(mcpActionKey(request)));
		void load(unread);
	}, [load, messages]);

	const answer = async (request, accept) => {
		const key = mcpActionKey(request);
		setAnsweringKey(key);
		try {
			const { action, line } = await answerMcpAction(assistantId, request, actions[key].version, accept);
			setActions((current) => ({ ...current, [key]: action }));
			if (line) onAnswered(line);
		} catch (error) {
			addToast(error.message || 'Unable to send your answer', 'error');
			await load([request]);
		} finally {
			setAnsweringKey(null);
		}
	};

	const isLatestLoaded = requestedMcpActions(messages.at(-1)?.toolCalls).every((request) => actions[mcpActionKey(request)]);

	return { assistantId, actions, answer, answeringKey, isAnswering: answeringKey !== null, isLatestLoaded, addToast };
}
