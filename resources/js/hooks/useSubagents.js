import { useCallback, useEffect, useRef, useState } from 'react';
import { answerSubagent, isUnfinished, loadSubagents, startedRuns, withSubagentUpdate } from '../utils/subagents.js';
import useConversationEvent from './useConversationEvent.js';

/** The subagents started in these messages, by run, as they work. */
export default function useSubagents({ assistantId, conversationId, messages, addToast }) {
	const [runs, setRuns] = useState({});
	const askedFor = useRef(new Set());

	const load = useCallback(async (run) => {
		try {
			const subagents = await loadSubagents(assistantId, conversationId, run);
			setRuns((current) => ({ ...current, [run]: subagents }));
		} catch (error) {
			addToast(error.message || 'Failed to load the subagents', 'error');
		}
	}, [assistantId, conversationId, addToast]);

	useEffect(() => {
		const unread = messages.flatMap(({ toolCalls }) => startedRuns(toolCalls)).filter((run) => !askedFor.current.has(run));
		unread.forEach((run) => {
			askedFor.current.add(run);
			void load(run);
		});
	}, [load, messages]);

	const applyUpdate = (update) => {
		setRuns((current) => withSubagentUpdate(current, update));
		if (!isUnfinished(update) || update.status === 'paused') void load(update.run);
	};
	useConversationEvent(conversationId, '.subagent.updated', applyUpdate);

	const answer = async (run, subagentId, choice) => {
		try {
			const answered = await answerSubagent(assistantId, conversationId, subagentId, choice);
			setRuns((current) => ({ ...current, [run]: current[run].map((subagent) => (subagent.id === subagentId ? answered : subagent)) }));
		} catch (error) {
			addToast(error.message || `Failed to ${choice} the subagent`, 'error');
		}
	};

	return { runs, answer };
}
