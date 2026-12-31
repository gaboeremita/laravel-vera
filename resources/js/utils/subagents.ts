import type { RunLimit, ToolCall } from '../types/chat.ts';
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

export type SubagentAnswer = 'stop' | 'resume' | 'finish';

const UNFINISHED: SubagentStatus[] = ['waiting', 'working', 'paused'];

export const isUnfinished = ({ status }: Pick<Subagent, 'status'>): boolean => UNFINISHED.includes(status);

/** The runs of subagents a message's tools started. */
export function startedRuns(toolCalls: ToolCall[] | null | undefined): string[] {
	return (toolCalls ?? []).flatMap((call) => call.result?.subagentRun ?? []);
}

/** The subagents of a run with what the server said about one of them, which never goes back to an earlier state. */
export function withSubagentUpdate(subagents: Subagent[], { id, status, stepCount }: Pick<SubagentUpdate, 'id' | 'status' | 'stepCount'>): Subagent[] {
	return subagents.map((subagent) => (subagent.id === id && isUnfinished(subagent) ? { ...subagent, status, stepCount } : subagent));
}

/** What a paused subagent asks for to go on, after what it ran out of. */
export function moreOf({ limitReached, extraSteps, extraMinutes }: Pick<Subagent, 'limitReached' | 'extraSteps' | 'extraMinutes'>): string | undefined {
	return limitReached === null ? undefined : { time: `${extraMinutes} more minutes`, steps: `${extraSteps} more steps`, attempts: 'Try again' }[limitReached];
}
