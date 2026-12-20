import { formatFigure } from '../../../utils/charts.js';

export const TEXT = { fill: 'var(--fg-1)', fontSize: 12 };
export const AXIS = { tick: { fill: 'var(--fg-2)', fontSize: 12 }, axisLine: { stroke: 'var(--border-2)' }, tickLine: false };
export const GRID = { stroke: 'var(--border-1)' };
export const GAP = { stroke: 'var(--bg-1)', strokeWidth: 2 };
export const CROSSHAIR = { stroke: 'var(--border-2)' };
export const MARGIN = { top: 24, right: 32, bottom: 0, left: 0 };

const DOT_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'star', 'cross', 'wye'];

/** Dots also differ by shape. A bubble keeps its circle, since its size is a figure. */
export function dotShape(type, index) {
	return type === 'scatter' ? DOT_SHAPES[index % DOT_SHAPES.length] : 'circle';
}

/** The figures printed next to the marks of a chart that shows its values. */
export function valueLabel({ showsValues, unit }, { position = 'top', labelUnit = unit } = {}) {
	return showsValues ? { ...TEXT, position, formatter: (value) => (value === null || value === undefined ? '' : formatFigure(value, labelUnit, { isShort: true })) } : false;
}

/** The line that shows a target or an average, on the axis named by `along`. */
export function referenceLine({ reference, unit }, along = 'y') {
	return {
		[along]: reference.value,
		stroke: 'var(--fg-2)',
		strokeWidth: 1.5,
		strokeDasharray: '6 4',
		ifOverflow: 'extendDomain',
		label: { ...TEXT, value: `${reference.label}: ${formatFigure(reference.value, unit)}`, position: along === 'y' ? 'insideBottomRight' : 'top' },
	};
}
