import { useState } from 'react';
import useSubagents from '../../hooks/useSubagents.ts';
import { useAnswerSubagentMutation } from '../../store/subagents.ts';
import type { RunOfConversation } from '../../store/subagents.ts';
import type { ConversationOfAssistant, RunLimit, ToolCall } from '../../types/chat.ts';
import { isUnfinished, moreOf, startedRuns } from '../../utils/subagents.ts';
import type { Subagent, SubagentAnswer, SubagentStatus } from '../../utils/subagents.ts';
import { formatUsage } from '../../utils/usage.ts';
import Accordion from '../common/Accordion.tsx';
import StatusBadge from '../common/StatusBadge.tsx';
import AgentToolCallsTrace from './AgentToolCallsTrace.tsx';
import CitedMarkdown from './CitedMarkdown.tsx';
import ThinkingBlock from './ThinkingBlock.tsx';

interface SubagentCardProps {
	subagent: Subagent;
	ofRun: RunOfConversation;
}

interface SubagentCardsProps {
	toolCalls: ToolCall[] | null | undefined;
	conversation: ConversationOfAssistant;
}

const STATUSES: Record<SubagentStatus, { label: string; color: string }> = {
	waiting: { label: 'waiting', color: 'text-fg-3' },
	working: { label: 'working', color: 'text-accent' },
	paused: { label: 'waiting for you', color: 'text-warning' },
	done: { label: 'done', color: 'text-success' },
	failed: { label: 'failed', color: 'text-danger' },
	stopped: { label: 'stopped', color: 'text-fg-3' },
};

const LIMITS: Record<RunLimit, string> = { steps: 'all its steps', time: 'all its time', attempts: 'all its attempts at a tool call that kept failing' };

function SubagentCard({ subagent, ofRun }: SubagentCardProps) {
	const isPaused = subagent.status === 'paused';
	const [chosenCollapsed, setChosenCollapsed] = useState<boolean | null>(null);
	const [sendAnswer, { isLoading: isAnswering }] = useAnswerSubagentMutation();
	const collapsed = chosenCollapsed ?? !isPaused;
	const { label, color } = STATUSES[subagent.status];
	const steps = `${subagent.stepCount} ${subagent.stepCount === 1 ? 'step' : 'steps'}`;

	const answer = async (choice: SubagentAnswer) => {
		await sendAnswer({ ...ofRun, subagentId: subagent.id, answer: choice });
		setChosenCollapsed(null);
	};

	return (
		<Accordion
			label="SUBAGENT"
			title={subagent.title}
			collapsed={collapsed}
			onToggle={() => setChosenCollapsed(!collapsed)}
			badge={<StatusBadge color={color}>{subagent.stepCount > 0 ? `${label} · ${steps}` : label}</StatusBadge>}
			actions={isUnfinished(subagent) && !isPaused && (
				<button type="button" onClick={() => void answer('stop')} disabled={isAnswering} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer disabled:cursor-default disabled:opacity-50 transition-colors">{isAnswering ? 'STOPPING...' : 'STOP'}</button>
			)}
		>
			<p className="text-fg-1 text-sm">{subagent.title}</p>
			<p className="text-fg-3 text-xs">{subagent.modelName}</p>
			{isPaused && (
				<div className="flex flex-wrap items-center gap-3">
					<p className="text-warning text-sm">It used {subagent.limitReached && LIMITS[subagent.limitReached]} and is waiting for you.</p>
					<button type="button" onClick={() => void answer('resume')} disabled={isAnswering} className="button-primary text-[0.7rem] uppercase">{moreOf(subagent)}</button>
					<button type="button" onClick={() => void answer('finish')} disabled={isAnswering} className="button-secondary text-[0.7rem] uppercase">Finish with what it has</button>
				</div>
			)}
			{subagent.error && <p className="text-danger text-xs">{subagent.error}</p>}
			{subagent.findings && <div className="text-fg-1 text-sm"><CitedMarkdown>{subagent.findings}</CitedMarkdown></div>}
			<ThinkingBlock content={subagent.task} label="Task" plain />
			<AgentToolCallsTrace toolCalls={subagent.toolCalls} callerName="Subagent" />
			{subagent.usage && subagent.usage.length > 0 && <ThinkingBlock content={formatUsage(subagent.usage)} label="Usage" plain />}
		</Accordion>
	);
}

function SubagentRun({ ofRun }: { ofRun: RunOfConversation }) {
	const subagents = useSubagents(ofRun);

	return (
		<div className="space-y-2">
			{subagents.map((subagent) => <SubagentCard key={subagent.id} subagent={subagent} ofRun={ofRun} />)}
		</div>
	);
}

/** The subagents a message's tools started. */
export default function SubagentCards({ toolCalls, conversation }: SubagentCardsProps) {
	return startedRuns(toolCalls).map((run) => <SubagentRun key={run} ofRun={{ ...conversation, run }} />);
}
