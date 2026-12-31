import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import Chart from '../components/common/charts/Chart.tsx';
import { citationOptions, withEveryDescription } from '../utils/citations.ts';
import { reportColors } from './reportDocument.ts';
import type { ReportDocument } from './reportDocument.ts';

interface CitationMarkProps {
	id: string;
	href: string;
	children: ReactNode;
}

interface CitationReturnProps {
	href: string;
	children: ReactNode;
	'aria-label'?: string;
}

interface CitedSourceProps {
	id: string;
	children: ReactNode;
}

export default function ReportPrint({ document: report }: { document: ReportDocument }) {
	const charts = new Map(report.charts.map((chart) => [chart.id, chart]));
	// react-markdown's type only has the tags of HTML, and citationOptions makes the others.
	const components = {
		'citation-mark': ({ id, href, children }: CitationMarkProps) => <a id={id} href={href}>[{children}]</a>,
		'citation-return': ({ href, children, 'aria-label': label }: CitationReturnProps) => <a className="source-return" href={href} aria-label={label}>{children}</a>,
		'cited-source': ({ id, children }: CitedSourceProps) => <li id={id}>{children}</li>,
		'source-list': ({ children }: { children: ReactNode }) => <section className="sources">{children}</section>,
		'placed-chart': ({ chartId }: { chartId: string }) => {
			const chart = charts.get(chartId);
			return chart ? <Chart chart={chart} print /> : <p className="missing-chart">Chart unavailable in the saved report.</p>;
		},
		img: ({ src, alt }: { src?: string; alt?: string }) => src ? <a href={src}>{alt || 'Image'}</a> : <span>{alt}</span>,
	} as Components;
	return (
		<div className="report" style={reportColors(report.brand)}>
			<main>
				<ReactMarkdown {...citationOptions('report-')} components={components}>{withEveryDescription(report.markdown)}</ReactMarkdown>
			</main>
		</div>
	);
}
