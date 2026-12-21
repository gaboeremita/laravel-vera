import { useState } from 'react';
import { isUnfinished, startedRuns } from '../../utils/subagents.js';
import { formatUsage } from '../../utils/usage.js';
import Accordion from '../common/Accordion.jsx';
import Markdown from '../common/Markdown.jsx';
import StatusBadge from '../common/StatusBadge.jsx';
import AgentToolCallsTrace from './AgentToolCallsTrace.jsx';
import ThinkingBlock from './ThinkingBlock.jsx';

const STATUSES = {
	waiting: { label: 'waiting', color: 'text-fg-3' },
	working: { label: 'working', color: 'text-accent' },
	done: { label: 'done', color: 'text-success' },
	failed: { label: 'failed', color: 'text-danger' },
	stopped: { label: 'stopped', color: 'text-fg-3' },
};

function SubagentCard({ subagent, onStop }) {
	const [collapsed, setCollapsed] = useState(true);
	const [isStopping, setIsStopping] = useState(false);
	const { label, color } = STATUSES[subagent.status];
	const steps = `${subagent.stepCount} ${subagent.stepCount === 1 ? 'step' : 'steps'}`;

	const stop = async () => {
		setIsStopping(true);
		await onStop();
		setIsStopping(false);
	};

	return (
		<Accordion
			label="SUBAGENT"
			title={subagent.title}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={<StatusBadge color={color}>{subagent.stepCount > 0 ? `${label} · ${steps}` : label}</StatusBadge>}
			actions={isUnfinished(subagent) && (
				<button type="button" onClick={() => void stop()} disabled={isStopping} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer disabled:cursor-default disabled:opacity-50 transition-colors">{isStopping ? 'STOPPING...' : 'STOP'}</button>
			)}
		>
			<p className="text-fg-1 text-sm">{subagent.title}</p>
			<p className="text-fg-3 text-xs">{subagent.modelName}</p>
			{subagent.error && <p className="text-danger text-xs">{subagent.error}</p>}
			{subagent.findings && <div className="text-fg-1 text-sm"><Markdown>{subagent.findings}</Markdown></div>}
			<ThinkingBlock content={subagent.task} label="Task" plain />
			<AgentToolCallsTrace toolCalls={subagent.toolCalls} />
			{subagent.usage?.length > 0 && <ThinkingBlock content={formatUsage(subagent.usage)} label="Usage" plain />}
		</Accordion>
	);
}

/** The subagents a message's tools started. `subagents` is what useSubagents returns. */
export default function SubagentCards({ toolCalls, subagents }) {
	const { runs, stop } = subagents;

	return startedRuns(toolCalls).map((run) => (
		<div key={run} className="space-y-2">
			{(runs[run] ?? []).map((subagent) => <SubagentCard key={subagent.id} subagent={subagent} onStop={() => stop(run, subagent.id)} />)}
		</div>
	));
}
