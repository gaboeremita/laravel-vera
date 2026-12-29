import { SunburstChart, Tooltip } from 'recharts';
import { chartTree, partsTotal } from '../../../utils/charts.js';
import PartTooltip from './PartTooltip.jsx';

/** A total split into groups in the inner ring, and each group into its parts in the outer one. */
export default function SunburstPlot({ chart }) {
	const groups = chartTree(chart).map((group) => ({ ...group, value: partsTotal(group.children) }));
	const total = partsTotal(groups);

	return (
		<SunburstChart data={{ name: '', value: total, children: groups }} stroke="var(--bg-1)" label={false}>
			<Tooltip content={<PartTooltip unit={chart.unit} whole={total} shareName="of the total" />} />
		</SunburstChart>
	);
}
