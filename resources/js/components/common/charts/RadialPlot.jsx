import { PolarAngleAxis, RadialBar, RadialBarChart, Tooltip } from 'recharts';
import { chartParts } from '../../../utils/charts.js';
import PartTooltip from './PartTooltip.jsx';

/** Progress towards a goal, with a ring for each thing. Without a goal, the largest fills its ring. */
export default function RadialPlot({ chart }) {
	const parts = chartParts(chart);
	const goal = chart.reference?.value;
	const full = goal ?? Math.max(...parts.map(({ value }) => value));

	return (
		<RadialBarChart data={parts} innerRadius="25%" outerRadius="100%" startAngle={90} endAngle={-270}>
			<PolarAngleAxis type="number" domain={[0, full]} tick={false} axisLine={false} />
			<Tooltip content={<PartTooltip unit={chart.unit} whole={goal} shareName="of the goal" />} />
			<RadialBar dataKey={({ value }) => Math.min(value, full)} background={{ fill: 'var(--bg-2)' }} cornerRadius={4} />
		</RadialBarChart>
	);
}
