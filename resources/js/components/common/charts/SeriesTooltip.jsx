import { formatPosition, pointFigures } from '../../../utils/charts.js';
import ChartTooltip from './ChartTooltip.jsx';

/** The figure of every series at one place of the chart. */
export default function SeriesTooltip({ active, payload, chart }) {
	const point = payload?.[0]?.payload;
	if (!active || !point) return null;

	return <ChartTooltip title={formatPosition(point.x)} rows={pointFigures(chart, point)} />;
}
