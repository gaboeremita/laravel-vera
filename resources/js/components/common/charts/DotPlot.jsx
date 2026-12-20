import { CartesianGrid, ReferenceLine, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { chartColor, formatFigure, formatPosition, pointFigures } from '../../../utils/charts.js';
import ChartTooltip from './ChartTooltip.jsx';
import { AXIS, CROSSHAIR, GRID, MARGIN, dotShape, referenceLine, valueLabel } from './chartStyles.js';

const BUBBLE_AREA = [60, 1200];

function DotTooltip({ active, payload, chart }) {
	const point = payload?.[0]?.payload;
	if (!active || !point) return null;

	const rows = [
		{ name: chart.x, value: formatPosition(point.x) },
		...pointFigures(chart, point),
		...(chart.size ? [{ name: chart.size, value: formatFigure(point.size, null) }] : []),
	];
	return <ChartTooltip title={point.name ?? ''} rows={rows} />;
}

/** How measures relate: a dot for each row, which grows with a third measure in a bubble chart. */
export default function DotPlot({ chart }) {
	const { type, unit, series, points, reference } = chart;

	return (
		<ScatterChart margin={MARGIN}>
			<CartesianGrid {...GRID} />
			<XAxis {...AXIS} dataKey="x" type="number" tickFormatter={formatPosition} />
			<YAxis {...AXIS} type="number" tickFormatter={(value) => formatFigure(value, unit, { isShort: true })} width="auto" />
			{type === 'bubble' && <ZAxis dataKey="size" range={BUBBLE_AREA} />}
			<Tooltip content={<DotTooltip chart={chart} />} cursor={CROSSHAIR} />
			{reference && <ReferenceLine {...referenceLine(chart)} />}
			{series.map((name, index) => (
				<Scatter
					key={name}
					name={name}
					data={points.filter(({ y }) => y[index] !== null)}
					dataKey={(point) => point.y[index]}
					fill={chartColor(index)}
					fillOpacity={type === 'bubble' ? 0.6 : 1}
					shape={dotShape(type, index)}
					label={valueLabel(chart)}
				/>
			))}
		</ScatterChart>
	);
}
