import { useContext, useId, useMemo, useState } from 'react';
import type { ComponentProps, MouseEvent, ReactNode } from 'react';
import type { Components } from 'react-markdown';
import { SourcesContext } from '../../contexts/sources.ts';
import { onOwnLines } from '../../utils/charts.ts';
import type { Chart as ChartData } from '../../utils/charts.ts';
import { citationOptions, withEveryDescription } from '../../utils/citations.ts';
import Chart from '../common/charts/Chart.tsx';
import Markdown from '../common/Markdown.tsx';
import Tooltip from '../common/Tooltip.tsx';
import SourceDetails from './SourceDetails.tsx';

interface JumpLinkProps extends ComponentProps<'a'> {
	href: string;
}

interface CitationMarkProps {
	id: string;
	href: string;
	description: string;
	children: string;
}

interface CitationReturnProps {
	href: string;
	'aria-label'?: string;
	children: ReactNode;
}

interface CitedSourceProps {
	id: string;
	sourceId: string;
	children: ReactNode;
}

interface CitedMarkdownProps {
	charts?: ChartData[];
	children: string | null | undefined;
}

const NO_CHARTS: ChartData[] = [];

/** A link to another place in the same text. */
function JumpLink({ href, children, ...props }: JumpLinkProps) {
	const jump = (event: MouseEvent) => {
		event.preventDefault();
		const target = document.getElementById(href.slice(1));
		target?.scrollIntoView({ block: 'center' });
		target?.focus({ preventScroll: true });
	};

	return <a href={href} onClick={jump} className="text-accent hover:text-accent/70 transition-colors" {...props}>{children}</a>;
}

function CitationMark({ id, href, description, children }: CitationMarkProps) {
	return (
		<Tooltip text={description}>
			<JumpLink id={id} href={href} aria-label={`Source ${children}: ${description}`}>[{children}]</JumpLink>
		</Tooltip>
	);
}

function CitationReturn({ href, 'aria-label': label, children }: CitationReturnProps) {
	return <JumpLink href={href} aria-label={label}>{children}</JumpLink>;
}

function CitedSource({ id, sourceId, children }: CitedSourceProps) {
	const conversation = useContext(SourcesContext);
	const [isOpen, setIsOpen] = useState(false);

	return (
		<li id={id} tabIndex={-1} className="text-fg-2 focus:text-fg-1 outline-none">
			{children}
			{conversation && <button type="button" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="text-fg-3 text-[0.65rem] tracking-[0.1em] uppercase hover:text-accent transition-colors cursor-pointer">{isOpen ? 'Hide source' : 'Show source'}</button>}
			{conversation && isOpen && <SourceDetails conversation={conversation} sourceId={sourceId} />}
		</li>
	);
}

function SourceList({ children }: { children: ReactNode }) {
	return <section className="mt-4 border-t border-line-1 text-xs [&>ol]:list-outside [&>ol]:space-y-2 [&>ol]:pl-6">{children}</section>;
}

function PlacedChart({ chart }: { chart: ChartData | undefined }) {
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
export default function CitedMarkdown({ charts = NO_CHARTS, children }: CitedMarkdownProps) {
	const idPrefix = useId();
	const options = useMemo(() => citationOptions(idPrefix), [idPrefix]);
	// react-markdown's type only has the tags of HTML, and these are the ones citationOptions makes.
	const components = useMemo(() => ({
		...CITATIONS,
		'placed-chart': ({ chartId }: { chartId: string }) => <PlacedChart chart={charts.find(({ id }) => id === chartId)} />,
	}) as Components, [charts]);

	return <Markdown {...options} components={components}>{withEveryDescription(onOwnLines(children ?? ''))}</Markdown>;
}
