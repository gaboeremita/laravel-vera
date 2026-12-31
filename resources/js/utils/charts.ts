import type { ToolCall } from '../types/chat.ts';
import { dateInWords } from './dates.ts';

export type ChartType = 'line' | 'bar' | 'area' | 'combo' | 'waterfall' | 'scatter' | 'bubble' | 'pie' | 'donut'
	| 'funnel' | 'treemap' | 'sunburst' | 'radar' | 'radial_bar' | 'sankey';

type Position = string | number | boolean | null;

/** A point of a chart, with a figure for each series, null where a series has none. */
export interface ChartPoint {
	x: Position;
	y: (number | null)[];
	name?: Position;
	size?: number | null;
	isTotal?: boolean;
}

/** A chart as the tool that draws them returns it. `x`, `value`, `seriesBy` and `size` are the names of its columns. */
export interface Chart {
	id: string;
	type: ChartType;
	title: string;
	x: string;
	value: string;
	unit: string | null;
	seriesBy: string | null;
	size: string | null;
	lines: string[];
	rightAxis: string[];
	rightUnit: string | null;
	reference: { value: number; label: string } | null;
	showsValues: boolean;
	isStacked: boolean;
	isHorizontal: boolean;
	hasEnteredFigures: boolean;
	hasCalculatedFigures: boolean;
	series: string[];
	points: ChartPoint[];
}

export interface ChartPart {
	name: string;
	value: number;
	fill: string;
}

export interface ChartGroup {
	name: string;
	fill: string;
	children: ChartPart[];
}

/** A bar of a waterfall. A total has no `from`. */
export interface WaterfallBar {
	name: string;
	amount: number;
	from: number | null;
	to: number;
	fill: string;
}

interface WaterfallAxis {
	domain: [start: number, end: number];
	base: number;
	isCut: boolean;
}

interface ChartFlows {
	nodes: { name: string }[];
	links: { source: number; target: number; value: number }[];
}

export interface PointFigure {
	name: string;
	value: string;
	color: string;
}

export interface LegendEntry {
	name: string;
	figure: string | null;
	color: string;
}

interface ChartTable {
	columns: string[];
	rows: Position[][];
}

const DATABASE_DATE = /^(\d{4}-\d{2}-\d{2})T00:00:00/;
const CURRENCY = /^\p{Sc}$/u;
const THEME_COLORS = 8;
const COLORED_BY_POINT: ChartType[] = ['pie', 'donut', 'radial_bar'];
const COLORED_ALIKE: ChartType[] = ['funnel', 'sankey'];
const PRINTED_IN_LEGEND: ChartType[] = ['pie', 'donut', 'radial_bar', 'sunburst'];
const GROUPED: ChartType[] = ['treemap', 'sunburst', 'sankey'];

/** The charts a message's tools drew. */
export function shownCharts(toolCalls: ToolCall[] | null | undefined): Chart[] {
	return (toolCalls ?? []).flatMap((call) => call.result?.chart ?? []);
}

const PLACE = /\s*\[chart:([a-z0-9]+)\]\s*/g;

/** A reply with the mark of each chart it places in a paragraph of its own. */
export function onOwnLines(content: string): string {
	return content.replace(PLACE, '\n\n[chart:$1]\n\n');
}

/** A reply without the places of its charts, for while it's being written and they aren't there yet. */
export function withoutChartPlaces(content: string): string {
	return content.replace(PLACE, '\n\n');
}

/** The charts of a reply that it leaves for the app to place. A delivered report leaves none: it shows the ones it chose. */
export function unplacedCharts(content: string | null | undefined, toolCalls: ToolCall[] | null | undefined): Chart[] {
	if (toolCalls?.some(({ name, result }) => name === 'deliver_report' && result)) return [];
	const placed = new Set(Array.from((content ?? '').matchAll(PLACE), ([, id]) => id));
	return shownCharts(toolCalls).filter(({ id }) => !placed.has(id));
}

/** A figure with its unit, such as $1,200.5, 12.5% or 30 orders. A short one, for an axis, reads $1.2K, and leaves out a unit in words. */
export function formatFigure(value: number, unit: string | null | undefined, { isShort = false }: { isShort?: boolean } = {}): string {
	const figure = Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 2, ...(isShort && { notation: 'compact' }) });
	const sign = value < 0 ? '-' : '';
	if (CURRENCY.test(unit ?? '')) return `${sign}${unit}${figure}`;
	if (unit === '%') return `${sign}${figure}%`;
	return `${sign}${figure}${unit && !isShort ? ` ${unit}` : ''}`;
}

/** Where a point stands on the x axis: a measure, a category, or a date as a database writes it. */
export function formatPosition(x: Position): string {
	if (typeof x === 'number') return x.toLocaleString();
	const [, date] = DATABASE_DATE.exec(String(x)) ?? [];
	return date ? dateInWords(date) : String(x ?? '');
}

export function formatShare(part: number, total: number): string {
	return `${((part / total) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
}

export function partsTotal(parts: { value: number }[]): number {
	return parts.reduce((sum, { value }) => sum + value, 0);
}

/** The color for a series or a slice, by its place in the chart: the theme's, then darker and lighter shades of them for as many as there are. */
export function chartColor(index: number): string {
	const color = `var(--chart-${(index % THEME_COLORS) + 1})`;
	const round = Math.floor(index / THEME_COLORS);
	if (round === 0) return color;
	const strength = Math.round(100 * 0.6 ** Math.ceil(round / 2));
	return `color-mix(in oklab, ${color} ${strength}%, var(${round % 2 === 1 ? '--fg-1' : '--bg-1'}))`;
}

/** The color for a part that comes in an order, such as a step: the theme's first color, fading towards the background. */
export function chartShade(index: number, count: number): string {
	const strength = Math.round(100 - (index * 65) / Math.max(count - 1, 1));
	return `color-mix(in oklab, var(--chart-1) ${strength}%, var(--bg-1))`;
}

/** The unit of a series, which is the second scale's when it's measured there. */
export function unitOf({ unit, rightAxis = [], rightUnit }: Partial<Pick<Chart, 'unit' | 'rightAxis' | 'rightUnit'>>, name: string): string | null | undefined {
	return rightAxis.includes(name) ? rightUnit : unit;
}

/** The figures of a point, one for each series that has one there. */
export function pointFigures(chart: Chart, { y }: Pick<ChartPoint, 'y'>): PointFigure[] {
	return chart.series.flatMap((name, index) => {
		const figure = y[index] ?? null;
		return figure === null ? [] : [{ name, value: formatFigure(figure, unitOf(chart, name)), color: chartColor(index) }];
	});
}

const WATERFALL_COLORS = { total: 'var(--chart-1)', up: 'var(--success)', down: 'var(--danger)' };
const CLOSE_TOTALS = 0.5;

/** The bars of a waterfall, each from where the one before left off. Totals start at the axis. */
export function waterfallBars({ points }: Pick<Chart, 'points'>): WaterfallBar[] {
	const bars: WaterfallBar[] = [];
	let reached = 0;
	for (const { x, y: [figure], isTotal } of points) {
		const amount = figure ?? 0;
		const from = isTotal ? null : reached;
		reached = isTotal ? amount : reached + amount;
		bars.push({ name: formatPosition(x), amount, from, to: reached, fill: WATERFALL_COLORS[isTotal ? 'total' : amount < 0 ? 'down' : 'up'] });
	}
	return bars;
}

/** The ends of a waterfall's axis. When its totals dwarf its steps, the axis starts near them, so the steps can be read. */
export function waterfallAxis(chart: Pick<Chart, 'points'>): WaterfallAxis {
	const reached = waterfallBars(chart).map(({ to }) => to);
	const [low, high] = [Math.min(...reached), Math.max(...reached)];
	const farthest = Math.max(Math.abs(low), Math.abs(high));
	const isCut = (low > 0 || high < 0) && high > low && high - low < farthest * CLOSE_TOTALS;
	const [start, end] = isCut ? [low, high] : [Math.min(low, 0), Math.max(high, 0)];
	const room = 10 ** Math.floor(Math.log10(end - start || 1));
	const ends: [number, number] = [Math.floor(start / room) * room, Math.ceil(end / room) * room];
	if (!isCut) return { domain: ends, base: 0, isCut };
	const base = low > 0 ? ends[0] - room : ends[1] + room;
	return { domain: low > 0 ? [base, ends[1]] : [ends[0], base], base, isCut };
}

/** The slices or steps of a chart that has one figure for each. */
export function chartParts({ points }: Pick<Chart, 'points'>): ChartPart[] {
	return points.flatMap(({ x, y: [value = null] }) => (value === null ? [] : [{ name: formatPosition(x), value }]))
		.map((part, index) => ({ ...part, fill: chartColor(index) }));
}

/** The series of a chart, each with the points that belong to it. Without groups, the points themselves, largest first. */
export function chartTree({ series, seriesBy, points }: Pick<Chart, 'series' | 'seriesBy' | 'points'>): (ChartPart | ChartGroup)[] {
	const partsOf = (index: number): ChartPart[] => points.map(({ x, y }) => ({ name: formatPosition(x), value: y[index] ?? 0, fill: chartColor(index) })).filter(({ value }) => value > 0);
	if (!seriesBy) return partsOf(0).sort((a, b) => b.value - a.value).map((part, index, parts) => ({ ...part, fill: chartShade(index, parts.length) }));
	return series.map((name, index) => ({ name, fill: chartColor(index), children: partsOf(index) })).filter(({ children }) => children.length > 0);
}

/** The flows of a sankey, between names listed once even when amounts both reach and leave them. */
export function chartFlows({ series, points }: Pick<Chart, 'series' | 'points'>): ChartFlows {
	const flows = points.flatMap(({ x, y }) => series.map((target, index) => ({ source: formatPosition(x), target, value: y[index] ?? 0 }))).filter(({ value }) => value > 0);
	const names = [...new Set(flows.flatMap(({ source, target }) => [source, target]))];
	return {
		nodes: names.map((name) => ({ name })),
		links: flows.map(({ source, target, value }) => ({ source: names.indexOf(source), target: names.indexOf(target), value })),
	};
}

/** What the colors of a chart stand for, with their figures where the marks have no room to print them. One color needs no explaining. */
export function chartLegend(chart: Chart): LegendEntry[] {
	const { type, unit, series, points } = chart;
	if (type === 'waterfall') {
		return [
			{ name: 'Total', figure: null, color: WATERFALL_COLORS.total },
			{ name: 'Adds', figure: null, color: WATERFALL_COLORS.up },
			{ name: 'Takes away', figure: null, color: WATERFALL_COLORS.down },
		];
	}
	if (COLORED_ALIKE.includes(type) || (series.length < 2 && !COLORED_BY_POINT.includes(type))) return [];

	const entries = COLORED_BY_POINT.includes(type)
		? chartParts(chart)
		: series.map((name, index) => ({ name, value: points.reduce((sum, { y }) => sum + (y[index] ?? 0), 0), fill: chartColor(index) }));
	const share = (value: number) => (type === 'radial_bar' ? '' : ` (${formatShare(value, partsTotal(entries))})`);
	const figure = (value: number) => (PRINTED_IN_LEGEND.includes(type) ? `${formatFigure(value, unit)}${share(value)}` : null);
	return entries.map(({ name, value, fill }) => ({ name, figure: figure(value), color: fill }));
}

/** The figures of a chart as the columns and rows of a table. */
export function chartTable(chart: Chart): ChartTable {
	const { type, x, value, unit, seriesBy, size, series, points } = chart;
	const figure = (number: number | null, figureUnit?: string | null) => (number === null ? '—' : formatFigure(number, figureUnit));

	if (GROUPED.includes(type) && seriesBy) {
		return {
			columns: [x, seriesBy, value],
			rows: points.flatMap((point) => series.flatMap((name, index) => ((point.y[index] ?? null) === null ? [] : [[formatPosition(point.x), name, figure(point.y[index] ?? null, unit)]]))),
		};
	}

	const hasNames = points.some(({ name }) => name !== undefined);
	return {
		columns: [...(hasNames ? ['Name'] : []), x, ...series, ...(size ? [size] : [])],
		rows: points.map((point) => [
			...(hasNames ? [point.name ?? null] : []),
			formatPosition(point.x),
			...series.map((name, index) => figure(point.y[index] ?? null, unitOf(chart, name))),
			...(size ? [figure(point.size ?? null)] : []),
		]),
	};
}
