import { Pie, PieChart, Tooltip } from 'recharts';
import { chartParts, partsTotal } from '../../../utils/charts.ts';
import PartTooltip from './PartTooltip.tsx';
import { GAP } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

/** How a total splits into a few parts. A donut leaves the middle open. */
export default function PiePlot({ chart }: PlotProps) {
	const parts = chartParts(chart);

	return (
		<PieChart>
			<Tooltip content={<PartTooltip unit={chart.unit} whole={partsTotal(parts)} shareName="of the total" />} />
			<Pie data={parts} dataKey="value" startAngle={90} endAngle={-270} innerRadius={chart.type === 'donut' ? '50%' : 0} outerRadius="95%" {...GAP} />
		</PieChart>
	);
}
