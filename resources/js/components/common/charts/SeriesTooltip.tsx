import { formatPosition, pointFigures } from '../../../utils/charts.ts';
import type { Chart, ChartPoint } from '../../../utils/charts.ts';
import ChartTooltip from './ChartTooltip.tsx';
import type { HoveredMark } from './chartStyles.ts';

/** The figure of every series at one place of the chart. */
export default function SeriesTooltip({ active, payload, chart }: HoveredMark<ChartPoint> & { chart: Chart }) {
	const point = payload?.[0]?.payload;
	if (!active || !point) return null;

	return <ChartTooltip title={formatPosition(point.x)} rows={pointFigures(chart, point)} />;
}
