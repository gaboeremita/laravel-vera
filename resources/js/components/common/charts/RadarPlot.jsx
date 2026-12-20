import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from 'recharts';
import { chartColor, formatFigure, formatPosition } from '../../../utils/charts.js';
import SeriesTooltip from './SeriesTooltip.jsx';
import { AXIS, GRID, TEXT, valueLabel } from './chartStyles.js';

const FIRST_SCORE_ANGLE = 90;

/** A figure of the scale, beside the line of the first score, with an outline that keeps it readable over the shapes. */
function ScaleFigure({ x, y, payload, unit }) {
	return (
		<text {...TEXT} fill="var(--fg-2)" x={x + 6} y={y + 12} stroke="var(--bg-1)" strokeWidth={3} paintOrder="stroke">
			{formatFigure(payload.value, unit, { isShort: true })}
		</text>
	);
}

/** Several scores of a few things, with an outline for each thing. */
export default function RadarPlot({ chart }) {
	return (
		<RadarChart data={chart.points}>
			<PolarGrid {...GRID} />
			<PolarAngleAxis {...AXIS} dataKey="x" tickFormatter={formatPosition} />
			<PolarRadiusAxis {...AXIS} axisLine={false} angle={FIRST_SCORE_ANGLE} tick={<ScaleFigure unit={chart.unit} />} />
			<Tooltip content={<SeriesTooltip chart={chart} />} />
			{chart.series.map((name, index) => (
				<Radar key={name} name={name} dataKey={(point) => point.y[index]} stroke={chartColor(index)} strokeWidth={2} fill={chartColor(index)} fillOpacity={0.1} label={valueLabel(chart)} />
			))}
		</RadarChart>
	);
}
