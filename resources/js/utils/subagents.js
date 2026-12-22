import { route } from 'ziggy-js';
import { api, readJson } from './api.js';

const UNFINISHED = ['waiting', 'working', 'paused'];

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

/** What a paused subagent asks for to go on, after what it ran out of. */
export function moreOf({ limitReached, extraSteps, extraMinutes }) {
	return { time: `${extraMinutes} more minutes`, steps: `${extraSteps} more steps`, attempts: 'Try again' }[limitReached];
}

/** Tells the server what to do with a subagent: 'stop' it, or 'resume' or 'finish' a paused one. */
export async function answerSubagent(assistantId, conversationId, subagentId, answer) {
	return readJson(await api.post(route(`conversations.subagents.${answer}`, { assistant: assistantId, conversation: conversationId, subagent: subagentId })));
}
