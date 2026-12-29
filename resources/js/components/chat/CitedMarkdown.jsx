import { useContext, useId, useMemo, useState } from 'react';
import { SourcesContext } from '../../contexts/sources.js';
import { onOwnLines } from '../../utils/charts.js';
import { citationOptions, withEveryDescription } from '../../utils/citations.js';
import Chart from '../common/charts/Chart.jsx';
import Markdown from '../common/Markdown.jsx';
import Tooltip from '../common/Tooltip.jsx';
import SourceDetails from './SourceDetails.jsx';

const NO_CHARTS = [];

/** A link to another place in the same text. */
function JumpLink({ href, children, ...props }) {
	const jump = (event) => {
		event.preventDefault();
		const target = document.getElementById(href.slice(1));
		target.scrollIntoView({ block: 'center' });
		target.focus({ preventScroll: true });
	};

	return <a href={href} onClick={jump} className="text-accent hover:text-accent/70 transition-colors" {...props}>{children}</a>;
}

function CitationMark({ id, href, description, children }) {
	return (
		<Tooltip text={description}>
			<JumpLink id={id} href={href} aria-label={`Source ${children}: ${description}`}>[{children}]</JumpLink>
		</Tooltip>
	);
}

function CitationReturn({ href, 'aria-label': label, children }) {
	return <JumpLink href={href} aria-label={label}>{children}</JumpLink>;
}

function CitedSource({ id, sourceId, children }) {
	const canOpen = useContext(SourcesContext) !== null;
	const [isOpen, setIsOpen] = useState(false);

	return (
		<li id={id} tabIndex={-1} className="text-fg-2 focus:text-fg-1 outline-none">
			{children}
			{canOpen && <button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase hover:text-accent transition-colors cursor-pointer">{isOpen ? 'Hide source' : 'Show source'}</button>}
			{isOpen && <SourceDetails sourceId={sourceId} />}
		</li>
	);
}

function SourceList({ children }) {
	return <section className="mt-4 border-t border-line-1 text-xs [&>ol]:list-outside [&>ol]:space-y-2 [&>ol]:pl-6">{children}</section>;
}

function PlacedChart({ chart }) {
	return chart
		? <div className="my-3"><Chart chart={chart} /></div>
		: <p className="text-fg-3 text-xs my-2">The chart that goes here is missing.</p>;
}

const CITATIONS = {
	'citation-mark': CitationMark,
	'citation-return': CitationReturn,
	'cited-source': CitedSource,
	'source-list': SourceList,
};

/** What an assistant or a subagent wrote, with the sources it cites and the charts of the conversation where it places them. */
export default function CitedMarkdown({ charts = NO_CHARTS, children }) {
	const idPrefix = useId();
	const options = useMemo(() => citationOptions(idPrefix), [idPrefix]);
	const components = useMemo(() => ({
		...CITATIONS,
		'placed-chart': ({ chartId }) => <PlacedChart chart={charts.find(({ id }) => id === chartId)} />,
	}), [charts]);

	return <Markdown {...options} components={components}>{withEveryDescription(onOwnLines(children ?? ''))}</Markdown>;
}
