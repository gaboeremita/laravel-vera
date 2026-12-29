import { useState } from 'react';
import { calledToolNames, hasFailed } from '../../utils/tools.js';
import CodeBlock from '../common/CodeBlock.jsx';

function Arrow({ isOpen }) {
	return <span className={`inline-block transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}>▶</span>;
}

/** One call in a line of its own, which opens what it returned. While the reply is being written there is nothing to open yet. */
function ToolCall({ call }) {
	const [isOpen, setIsOpen] = useState(false);
	const status = (
		<>
			{call.isRunning && <span className="text-accent animate-pulse">running</span>}
			{hasFailed(call) && <span className="text-danger">failed</span>}
		</>
	);

	if (call.result === undefined) return <li className="flex items-center gap-2"><span>{call.name}</span>{status}</li>;

	return (
		<li>
			<button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="flex items-center gap-2 text-left hover:text-fg-2 transition-colors cursor-pointer">
				<Arrow isOpen={isOpen} />
				<span>{call.name}</span>
				{status}
			</button>
			{isOpen && (
				<div className="mt-1 mb-2 pl-4 space-y-2">
					{call.name === 'run_program' && call.arguments.code && <CodeBlock wraps>{call.arguments.code}</CodeBlock>}
					<div className="whitespace-pre-wrap">{call.error ? `Error: ${call.error}` : JSON.stringify(call.result)}</div>
				</div>
			)}
		</li>
	);
}

/** The tools an agent called, a line for each in the order of the calls. */
export default function AgentToolCallsTrace({ toolCalls }) {
	const [isOpen, setIsOpen] = useState(true);

	if (!toolCalls || toolCalls.length === 0) return null;

	const count = `${toolCalls.length} tool call${toolCalls.length === 1 ? '' : 's'}`;

	return (
		<div className="my-3">
			<button
				type="button"
				onClick={() => setIsOpen(!isOpen)}
				aria-expanded={isOpen}
				className="flex items-center gap-1.5 text-left text-[0.7rem] tracking-[0.1em] uppercase text-fg-3 hover:text-fg-2 transition-colors cursor-pointer"
			>
				<Arrow isOpen={isOpen} />
				{isOpen ? count : `${count}: ${calledToolNames(toolCalls).join(', ')}`}
			</button>
			{isOpen && (
				<ul className="mt-2 pl-4 border-l border-line-1 text-[0.75rem] leading-relaxed text-fg-3 space-y-1">
					{toolCalls.map((call, index) => <ToolCall key={index} call={call} />)}
				</ul>
			)}
		</div>
	);
}
