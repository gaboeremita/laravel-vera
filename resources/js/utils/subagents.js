import { route } from 'ziggy-js';
import { api, readJson } from './api.js';

const UNFINISHED = ['waiting', 'working'];

export const isUnfinished = ({ status }) => UNFINISHED.includes(status);

/** The runs of subagents a message's tools started. */
export function startedRuns(toolCalls) {
	return (toolCalls ?? []).flatMap((call) => call.result?.subagentRun ?? []);
}

/** The runs with what the server said about one of their subagents, which never goes back to an earlier state. */
export function withSubagentUpdate(runs, { id, run, status, stepCount }) {
	if (!runs[run]) return runs;
	return {
		...runs,
		[run]: runs[run].map((subagent) => (subagent.id === id && isUnfinished(subagent) ? { ...subagent, status, stepCount } : subagent)),
	};
}

export async function loadSubagents(assistantId, conversationId, run) {
	return readJson(await api.get(route('conversations.subagents.index', { assistant: assistantId, conversation: conversationId, run })));
}

export async function stopSubagent(assistantId, conversationId, subagentId) {
	return readJson(await api.post(route('conversations.subagents.stop', { assistant: assistantId, conversation: conversationId, subagent: subagentId })));
}
