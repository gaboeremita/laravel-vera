import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from 'recharts';
import { chartColor, formatFigure, formatPosition } from '../../../utils/charts.ts';
import type { ChartPoint } from '../../../utils/charts.ts';
import SeriesTooltip from './SeriesTooltip.tsx';
import { AXIS, GRID, TEXT, valueLabel } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

const FIRST_SCORE_ANGLE = 90;

interface ScaleFigureProps {
	unit: string | null;
	x?: number;
	y?: number;
	payload?: { value: number };
}

/** A figure of the scale, beside the line of the first score, with an outline that keeps it readable over the shapes. */
function ScaleFigure({ unit, x = 0, y = 0, payload }: ScaleFigureProps) {
	if (!payload) return null;

	return (
		<text {...TEXT} fill="var(--fg-2)" x={x + 6} y={y + 12} stroke="var(--bg-1)" strokeWidth={3} paintOrder="stroke">
			{formatFigure(payload.value, unit, { isShort: true })}
		</text>
	);
}

/** Several scores of a few things, with an outline for each thing. */
export default function RadarPlot({ chart }: PlotProps) {
	return (
		<RadarChart data={chart.points}>
			<PolarGrid {...GRID} />
			<PolarAngleAxis {...AXIS} dataKey="x" tickFormatter={formatPosition} />
			<PolarRadiusAxis {...AXIS} axisLine={false} angle={FIRST_SCORE_ANGLE} tick={<ScaleFigure unit={chart.unit} />} />
			<Tooltip content={<SeriesTooltip chart={chart} />} />
			{chart.series.map((name, index) => (
				<Radar key={name} name={name} dataKey={(point: ChartPoint) => point.y[index]} stroke={chartColor(index)} strokeWidth={2} fill={chartColor(index)} fillOpacity={0.1} label={valueLabel(chart)} />
			))}
		</RadarChart>
	);
}
