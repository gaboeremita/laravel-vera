import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { ToolCall as Call } from '../../types/chat.ts';
import { requestSummary } from '../../utils/readable.ts';
import { hasFailed, toolCallText } from '../../utils/tools.ts';
import Readable from '../common/Readable.tsx';
import ThinkingBlock from './ThinkingBlock.tsx';

function ToolCallDetails({ call }: { call: Call }) {
	const { error, result, ...rest } = call.result ?? {};

	return (
		<div className="pl-9 pr-3 pb-3 space-y-3">
			<p className="text-accent">{call.name}</p>
			{Object.keys(call.arguments ?? {}).length > 0 && <Readable value={call.arguments} isBoxed />}
			{hasFailed(call) && <p className="text-danger whitespace-pre-wrap break-words">{call.error ?? error}</p>}
			{result !== undefined && <Readable value={result} />}
			{Object.keys(rest).length > 0 && <Readable value={rest} />}
		</div>
	);
}

/** One call, which opens what it asked for and what it returned. While the reply is being written there is nothing to open yet. */
function ToolCall({ call, callerName }: { call: Call; callerName: string }) {
	const [isOpen, setIsOpen] = useState(false);
	const line = (
		<>
			<span className="shrink-0">
				{toolCallText(call, callerName)}
				{hasFailed(call) && <span className="text-danger"> (failed)</span>}
			</span>
			<span className="min-w-0 flex-1 truncate opacity-70">{requestSummary(call.arguments)}</span>
		</>
	);

	if (call.result === undefined) return <li className="flex gap-3 px-3 py-2">{line}</li>;

	return (
		<li>
			<button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="w-full flex items-center gap-3 px-3 py-2 text-left hover:text-fg-1 transition-colors cursor-pointer">
				{line}
				<ChevronRight size={14} aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
			</button>
			{isOpen && <ToolCallDetails call={call} />}
		</li>
	);
}

/** The tools an agent called, behind a line that opens them in the order of the calls. */
export default function AgentToolCallsTrace({ toolCalls, callerName }: { toolCalls: Call[] | null | undefined; callerName: string }) {
	if (!toolCalls || toolCalls.length === 0) return null;

	return (
		<ThinkingBlock label={`${toolCalls.length} tool call${toolCalls.length === 1 ? '' : 's'}`}>
			<ul className="border border-line-1 divide-y divide-line-1 text-[0.75rem] leading-relaxed text-fg-3">
				{toolCalls.map((call, index) => <ToolCall key={index} call={call} callerName={callerName} />)}
			</ul>
		</ThinkingBlock>
	);
}
