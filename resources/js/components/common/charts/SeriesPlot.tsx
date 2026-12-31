import { Area, Bar, BarStack, CartesianGrid, ComposedChart, LabelList, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { chartColor, formatFigure, formatPosition, unitOf } from '../../../utils/charts.ts';
import type { Chart, ChartPoint } from '../../../utils/charts.ts';
import SeriesTooltip from './SeriesTooltip.tsx';
import { AXIS, CROSSHAIR, GAP, GRID, MARGIN, referenceLine, valueLabel } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

const MAX_POINTS_WITH_DOTS = 40;
const AXIS_SIDES = ['left', 'right'] as const;

type AxisSide = 'left' | 'right';

/** How one series is drawn. */
interface SeriesMark {
	name: string;
	mark: Chart['type'];
	color: string;
	axis: AxisSide;
	isStacked: boolean;
	valueOf: (point: ChartPoint) => number | null | undefined;
}

type CornerRadius = [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];

function markOf({ type, lines = [] }: Chart, name: string) {
	if (type !== 'combo') return type;
	return lines.includes(name) ? 'line' : 'bar';
}

/** Trends and comparisons: lines, areas, bars, or bars with lines over them. */
export default function SeriesPlot({ chart, print = false }: PlotProps) {
	const { type, unit, series, points, isStacked, isHorizontal, rightAxis = [], rightUnit, reference, showsValues } = chart;
	const isFlat = type === 'bar' && isHorizontal;
	const valueSide = isFlat ? 'right' : 'top';
	const roundedEnd: CornerRadius = isFlat ? [0, 4, 4, 0] : [4, 4, 0, 0];
	const positions = { dataKey: 'x', type: 'category', tickFormatter: formatPosition } as const;
	const figures = (axisUnit: string | null) => ({ type: 'number', tickFormatter: (value: number) => formatFigure(value, axisUnit, { isShort: true }) }) as const;

	const marks = series.map((name, index): SeriesMark => {
		const mark = markOf(chart, name);
		return { name, mark, color: chartColor(index), axis: rightAxis.includes(name) ? 'right' : 'left', isStacked: isStacked && mark !== 'line', valueOf: (point) => point.y[index] };
	});
	const bars = marks.filter(({ mark }) => mark === 'bar');
	const stacked = marks.filter((mark) => mark.isStacked && mark.axis === 'left');

	const propsOf = ({ name, axis, valueOf, isStacked: isPartOfStack }: SeriesMark) => ({
		name,
		yAxisId: axis,
		dataKey: valueOf,
		label: !isPartOfStack && valueLabel(chart, { position: valueSide, labelUnit: unitOf(chart, name) }),
	});
	const drawBar = (bar: SeriesMark) => <Bar key={bar.name} {...propsOf(bar)} fill={bar.color} maxBarSize={24} {...(bar.isStacked ? GAP : { radius: roundedEnd })} />;

	return (
		<ComposedChart data={points} layout={isFlat ? 'vertical' : 'horizontal'} barGap={2} margin={MARGIN}>
			<CartesianGrid {...GRID} yAxisId="left" vertical={Boolean(isFlat)} horizontal={!isFlat} />
			<XAxis {...AXIS} {...(isFlat ? figures(unit) : positions)} padding={print && type === 'line' ? { left: 20, right: 20 } : undefined} />
			<YAxis {...AXIS} {...(isFlat ? positions : figures(unit))} yAxisId="left" width="auto" />
			{rightAxis.length > 0 && <YAxis {...AXIS} {...figures(rightUnit)} yAxisId="right" orientation="right" width="auto" />}
			<Tooltip content={<SeriesTooltip chart={chart} />} cursor={bars.length > 0 ? { fill: 'var(--bg-2)' } : CROSSHAIR} />
			{marks.filter(({ mark }) => mark === 'area').map((area) => (
				<Area key={area.name} {...propsOf(area)} stroke={area.color} strokeWidth={2} fill={area.color} fillOpacity={area.isStacked ? 0.5 : 0.1} stackId={area.isStacked ? area.axis : undefined} />
			))}
			{isStacked
				? AXIS_SIDES.map((axis) => <BarStack key={axis} stackId={axis} radius={roundedEnd}>{bars.filter((bar) => bar.axis === axis).map(drawBar)}</BarStack>)
				: bars.map(drawBar)}
			{reference && <ReferenceLine {...referenceLine({ reference, unit }, isFlat ? 'x' : 'y')} {...(print && { label: false })} yAxisId="left" />}
			{marks.filter(({ mark }) => mark === 'line').map((line) => (
				<Line
					key={line.name}
					{...propsOf(line)}
					stroke={line.color}
					strokeWidth={2}
					dot={points.length <= MAX_POINTS_WITH_DOTS && { r: 3, fill: line.color, strokeWidth: 0 }}
					activeDot={{ r: 5, fill: line.color, ...GAP }}
				/>
			))}
			{showsValues && stacked.length > 0 && (
				<Line yAxisId="left" dataKey={(point: ChartPoint) => stacked.reduce((total, { valueOf }) => total + (valueOf(point) ?? 0), 0)} stroke="none" dot={false} activeDot={false}>
					<LabelList {...valueLabel(chart, { position: valueSide })} />
				</Line>
			)}
		</ComposedChart>
	);
}
