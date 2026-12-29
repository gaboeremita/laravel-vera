import ReactMarkdown from 'react-markdown';
import Chart from '../components/common/charts/Chart.jsx';
import { citationOptions, withEveryDescription } from '../utils/citations.js';
import { reportColors } from './reportDocument.js';

export default function ReportPrint({ document: report }) {
	const charts = new Map(report.charts.map((chart) => [chart.id, chart]));
	const components = {
		'citation-mark': ({ id, href, children }) => <a id={id} href={href}>[{children}]</a>,
		'citation-return': ({ href, children, 'aria-label': label }) => <a className="source-return" href={href} aria-label={label}>{children}</a>,
		'cited-source': ({ id, children }) => <li id={id}>{children}</li>,
		'source-list': ({ children }) => <section className="sources">{children}</section>,
		'placed-chart': ({ chartId }) => {
			const chart = charts.get(chartId);
			return chart ? <Chart chart={chart} print /> : <p className="missing-chart">Chart unavailable in the saved report.</p>;
		},
		img: ({ src, alt }) => src ? <a href={src}>{alt || 'Image'}</a> : <span>{alt}</span>,
	};
	return (
		<div className="report" style={reportColors(report.brand)}>
			<main>
				<ReactMarkdown {...citationOptions('report-')} components={components}>{withEveryDescription(report.markdown)}</ReactMarkdown>
			</main>
		</div>
	);
}
