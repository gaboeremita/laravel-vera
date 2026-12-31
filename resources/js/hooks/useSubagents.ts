import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../types/chat.ts';
import { failureReason } from '../utils/reportChange.ts';
import { answerSubagent, isUnfinished, loadSubagents, startedRuns, withSubagentUpdate } from '../utils/subagents.ts';
import type { SubagentAnswer, SubagentRuns, SubagentUpdate } from '../utils/subagents.ts';
import useConversationEvent from './useConversationEvent.ts';
import { useAppDispatch } from '../store/hooks.ts';
import { toastShown } from '../store/toasts.ts';

interface SubagentsOptions {
	assistantId: number | string;
	conversationId: number | string;
	messages: ChatMessage[];
}

export interface Subagents {
	runs: SubagentRuns;
	answer: (run: string, subagentId: number, choice: SubagentAnswer) => Promise<void>;
}

/** The subagents started in these messages, by run, as they work. */
export default function useSubagents({ assistantId, conversationId, messages }: SubagentsOptions): Subagents {
	const dispatch = useAppDispatch();
	const [runs, setRuns] = useState<SubagentRuns>({});
	const askedFor = useRef(new Set<string>());

	const load = useCallback(async (run: string) => {
		try {
			const subagents = await loadSubagents(assistantId, conversationId, run);
			setRuns((current) => ({ ...current, [run]: subagents }));
		} catch (error) {
			dispatch(toastShown(failureReason(error, 'Failed to load the subagents'), 'error'));
		}
	}, [assistantId, conversationId, dispatch]);

	useEffect(() => {
		const unread = messages.flatMap(({ toolCalls }) => startedRuns(toolCalls)).filter((run) => !askedFor.current.has(run));
		unread.forEach((run) => {
			askedFor.current.add(run);
			void load(run);
		});
	}, [load, messages]);

	const applyUpdate = (update: SubagentUpdate) => {
		setRuns((current) => withSubagentUpdate(current, update));
		if (!isUnfinished(update) || update.status === 'paused') void load(update.run);
	};
	useConversationEvent(conversationId, '.subagent.updated', applyUpdate);

	const answer = async (run: string, subagentId: number, choice: SubagentAnswer) => {
		try {
			const answered = await answerSubagent(assistantId, conversationId, subagentId, choice);
			setRuns((current) => ({ ...current, [run]: (current[run] ?? []).map((subagent) => (subagent.id === subagentId ? answered : subagent)) }));
		} catch (error) {
			dispatch(toastShown(failureReason(error, `Failed to ${choice} the subagent`), 'error'));
		}
	};

	return { runs, answer };
}
