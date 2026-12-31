import { SunburstChart, Tooltip } from 'recharts';
import { chartTree, partsTotal } from '../../../utils/charts.ts';
import PartTooltip from './PartTooltip.tsx';
import type { PlotProps } from './chartStyles.ts';

/** A total split into groups in the inner ring, and each group into its parts in the outer one. */
export default function SunburstPlot({ chart }: PlotProps) {
	const groups = chartTree(chart).map((node) => ('children' in node ? { ...node, value: partsTotal(node.children) } : node));
	const total = partsTotal(groups);

	return (
		<SunburstChart data={{ name: '', value: total, children: groups }} stroke="var(--bg-1)" label={false}>
			<Tooltip content={<PartTooltip unit={chart.unit} whole={total} shareName="of the total" />} />
		</SunburstChart>
	);
}
