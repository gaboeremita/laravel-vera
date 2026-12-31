import { lazy, Suspense } from 'react';
import { chartTable, formatFigure, waterfallAxis } from '../../../utils/charts.ts';
import type { Chart as ChartData } from '../../../utils/charts.ts';
import CollapsibleSection from '../CollapsibleSection.tsx';
import { Table, TableCell, TableHead, TableHeader } from '../Table.tsx';

const ChartPlot = lazy(() => import('./ChartPlot.tsx'));

const HEIGHT_PX = 300;
const ROW_PX = 28;

/** Flat bars and flows need room for each one, so their chart grows with them. */
function plotHeight({ type, isHorizontal, isStacked, series, points }: ChartData) {
	if (type === 'sankey') return Math.max(HEIGHT_PX, Math.max(points.length, series.length) * ROW_PX);
	if (type === 'bar' && isHorizontal) return Math.max(HEIGHT_PX, points.length * (isStacked ? 1 : series.length) * ROW_PX);
	if (type === 'waterfall') return Math.max(HEIGHT_PX, points.length * ROW_PX);
	return HEIGHT_PX;
}

/** What the chart's axes or rings measure, where the title can't be relied on to say it. */
function measureOf(chart: ChartData) {
	const { type, x, size, unit, reference } = chart;
	if (type === 'waterfall' && waterfallAxis(chart).isCut) return 'The axis starts near the totals to show the steps.';
	if (type === 'scatter') return x;
	if (type === 'bubble') return `${x} (dot size: ${size})`;
	if (type === 'radial_bar' && reference) return `Full ring: ${reference.label}, ${formatFigure(reference.value, unit)}`;
	return null;
}

function referenceNote(reference: NonNullable<ChartData['reference']>, unit: string | null) {
	const value = formatFigure(reference.value, unit);
	return reference.label.includes(value) ? reference.label : `${reference.label}: ${value}`;
}

function ChartTable({ chart }: { chart: ChartData }) {
	const { columns, rows } = chartTable(chart);

	return (
		<Table>
			<TableHead><tr>{columns.map((column) => <TableHeader key={column}>{column}</TableHeader>)}</tr></TableHead>
			<tbody>
				{rows.map((cells, row) => <tr key={row}>{cells.map((cell, column) => <TableCell key={columns[column]}>{cell}</TableCell>)}</tr>)}
			</tbody>
		</Table>
	);
}

/** A chart as BuildChart makes it on the server, with its figures also in a table. */
export default function Chart({ chart, print = false }: { chart: ChartData; print?: boolean }) {
	const height = plotHeight(chart);
	const measure = measureOf(chart);

	if (print) {
		const drawsPlot = height <= 500;
		return (
			<figure className="report-chart" data-expects-plot={drawsPlot || undefined}>
				<figcaption>{chart.title}</figcaption>
				{drawsPlot
					? <Suspense fallback={null}><ChartPlot chart={chart} height={height} print /></Suspense>
					: <><p>The figures are listed in a table to fit the printed page.</p><ChartTable chart={chart} /></>}
				<div className="report-chart-notes">
					{chart.reference && <span>{referenceNote(chart.reference, chart.unit)}</span>}
					{measure && <span>{measure}</span>}
					{chart.hasEnteredFigures && <span>Figures entered by the assistant</span>}
					{chart.hasCalculatedFigures && <span>Figures calculated by the assistant</span>}
				</div>
			</figure>
		);
	}

	return (
		<figure className="bg-bg-1 border border-line-1 p-4 space-y-3">
			<figcaption className="text-fg-1 text-sm">{chart.title}</figcaption>
			<Suspense fallback={<div style={{ height }} />}>
				<ChartPlot chart={chart} height={height} />
			</Suspense>
			{measure && <p className="text-fg-2 text-xs text-center">{measure}</p>}
			{chart.hasEnteredFigures && <p className="text-fg-3 text-xs">Figures entered by the assistant</p>}
			{chart.hasCalculatedFigures && <p className="text-fg-3 text-xs">Figures calculated by the assistant</p>}
			<CollapsibleSection title="Table">
				<ChartTable chart={chart} />
			</CollapsibleSection>
		</figure>
	);
}
