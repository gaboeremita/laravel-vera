import { formatFigure } from '../../../utils/charts.ts';
import type { Chart, ChartType } from '../../../utils/charts.ts';

export interface PlotProps {
	chart: Chart;
	print?: boolean;
}

/** What the chart library adds to a tooltip's content: whether the mouse is on a mark, and the data of that mark. */
export interface HoveredMark<Data> {
	active?: boolean;
	payload?: { name?: string; value?: number; payload?: Data }[];
}

type LabelSide = 'top' | 'right';

type DotShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'star' | 'cross' | 'wye';

interface ValueLabel {
	fill: string;
	fontSize: number;
	position: LabelSide;
	formatter: (value: unknown) => string;
}

interface ReferenceLineStyle {
	x?: number;
	y?: number;
	stroke: string;
	strokeWidth: number;
	strokeDasharray: string;
	ifOverflow: 'extendDomain';
	label: { fill: string; fontSize: number; value: string; position: 'insideBottomRight' | 'top' };
}

export const TEXT = { fill: 'var(--fg-1)', fontSize: 12 };
export const AXIS = { tick: { fill: 'var(--fg-2)', fontSize: 12 }, axisLine: { stroke: 'var(--border-2)' }, tickLine: false };
export const GRID = { stroke: 'var(--border-1)' };
export const GAP = { stroke: 'var(--bg-1)', strokeWidth: 2 };
export const CROSSHAIR = { stroke: 'var(--border-2)' };
export const MARGIN = { top: 24, right: 32, bottom: 0, left: 0 };

const DOT_SHAPES: DotShape[] = ['circle', 'square', 'triangle', 'diamond', 'star', 'cross', 'wye'];

/** Dots also differ by shape. A bubble keeps its circle, since its size is a figure. */
export function dotShape(type: ChartType, index: number): DotShape {
	return (type === 'scatter' && DOT_SHAPES[index % DOT_SHAPES.length]) || 'circle';
}

/** The figures printed next to the marks of a chart that shows its values. */
export function valueLabel(
	{ showsValues, unit }: Pick<Chart, 'showsValues' | 'unit'>,
	{ position = 'top', labelUnit = unit }: { position?: LabelSide; labelUnit?: string | null } = {},
): ValueLabel | false {
	return showsValues ? { ...TEXT, position, formatter: (value) => (typeof value === 'number' ? formatFigure(value, labelUnit, { isShort: true }) : '') } : false;
}

/** The line that shows a target or an average, on the axis named by `along`. */
export function referenceLine({ reference, unit }: { reference: NonNullable<Chart['reference']>; unit: string | null }, along: 'x' | 'y' = 'y'): ReferenceLineStyle {
	return {
		...(along === 'x' ? { x: reference.value } : { y: reference.value }),
		stroke: 'var(--fg-2)',
		strokeWidth: 1.5,
		strokeDasharray: '6 4',
		ifOverflow: 'extendDomain',
		label: { ...TEXT, value: `${reference.label}: ${formatFigure(reference.value, unit)}`, position: along === 'y' ? 'insideBottomRight' : 'top' },
	};
}
