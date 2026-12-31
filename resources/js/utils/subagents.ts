import { route } from 'ziggy-js';
import type { RunLimit, ToolCall } from '../types/chat.ts';
import { api, readJson } from './api.ts';
import type { TokenUsage } from './usage.ts';

export type SubagentStatus = 'waiting' | 'working' | 'paused' | 'done' | 'failed' | 'stopped';

export interface Subagent {
	id: number;
	title: string;
	task: string;
	modelName: string | null;
	status: SubagentStatus;
	stepCount: number;
	toolCalls: ToolCall[];
	findings: string | null;
	usage: TokenUsage[] | null;
	error: string | null;
	limitReached: RunLimit | null;
	extraSteps: number;
	extraMinutes: number;
}

/** What the server broadcasts while a subagent works. */
export interface SubagentUpdate {
	id: number;
	run: string;
	status: SubagentStatus;
	stepCount: number;
}

/** Subagents by the run they were started in. */
export type SubagentRuns = Record<string, Subagent[]>;

export type SubagentAnswer = 'stop' | 'resume' | 'finish';

const UNFINISHED: SubagentStatus[] = ['waiting', 'working', 'paused'];

export const isUnfinished = ({ status }: Pick<Subagent, 'status'>): boolean => UNFINISHED.includes(status);

/** The runs of subagents a message's tools started. */
export function startedRuns(toolCalls: ToolCall[] | null | undefined): string[] {
	return (toolCalls ?? []).flatMap((call) => call.result?.subagentRun ?? []);
}

/** The runs with what the server said about one of their subagents, which never goes back to an earlier state. */
export function withSubagentUpdate(runs: SubagentRuns, { id, run, status, stepCount }: SubagentUpdate): SubagentRuns {
	const subagents = runs[run];
	if (!subagents) return runs;
	return {
		...runs,
		[run]: subagents.map((subagent) => (subagent.id === id && isUnfinished(subagent) ? { ...subagent, status, stepCount } : subagent)),
	};
}

export async function loadSubagents(assistantId: number | string, conversationId: number | string, run: string): Promise<Subagent[]> {
	return readJson(await api.get(route('conversations.subagents.index', { assistant: assistantId, conversation: conversationId, run })));
}

/** What a paused subagent asks for to go on, after what it ran out of. */
export function moreOf({ limitReached, extraSteps, extraMinutes }: Pick<Subagent, 'limitReached' | 'extraSteps' | 'extraMinutes'>): string | undefined {
	return limitReached === null ? undefined : { time: `${extraMinutes} more minutes`, steps: `${extraSteps} more steps`, attempts: 'Try again' }[limitReached];
}

/** Tells the server what to do with a subagent: 'stop' it, or 'resume' or 'finish' a paused one. */
export async function answerSubagent(assistantId: number | string, conversationId: number | string, subagentId: number, answer: SubagentAnswer): Promise<Subagent> {
	return readJson(await api.post(route(`conversations.subagents.${answer}`, { assistant: assistantId, conversation: conversationId, subagent: subagentId })));
}
