import { useAppDispatch } from '../store/hooks.ts';
import { serverApi } from '../store/serverApi.ts';
import { subagentsApi, useSubagentsQuery } from '../store/subagents.ts';
import type { RunOfConversation } from '../store/subagents.ts';
import { isUnfinished, withSubagentUpdate } from '../utils/subagents.ts';
import type { Subagent, SubagentUpdate } from '../utils/subagents.ts';
import useConversationEvent from './useConversationEvent.ts';

const NONE_LOADED: Subagent[] = [];

/** The subagents of a run, as they work. */
export default function useSubagents(ofRun: RunOfConversation): Subagent[] {
	const dispatch = useAppDispatch();
	const { data: subagents = NONE_LOADED } = useSubagentsQuery(ofRun);

	useConversationEvent<SubagentUpdate>(ofRun.conversationId, '.subagent.updated', (update) => {
		if (update.run !== ofRun.run) return;
		dispatch(subagentsApi.util.updateQueryData('subagents', ofRun, (current) => withSubagentUpdate(current, update)));
		// The update doesn't have what the subagent found, or what a paused one needs.
		if (!isUnfinished(update) || update.status === 'paused') dispatch(serverApi.util.invalidateTags([{ type: 'Subagent', id: update.run }]));
	});

	return subagents;
}
