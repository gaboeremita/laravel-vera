import { Funnel, FunnelChart, LabelList, Text, Tooltip, usePlotArea } from 'recharts';
import { chartParts, chartShade, formatFigure, formatShare } from '../../../utils/charts.ts';
import PartTooltip from './PartTooltip.tsx';
import { GAP, TEXT } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

const ROOM_FOR_NAMES = { top: 8, right: 130, bottom: 8, left: 130 };
const NAME_GAP_PX = 8;

interface StepLabelProps {
	steps: { name: string; figure: string }[];
	y?: number;
	height?: number;
	index?: number;
}

/** The name and figures of a step, in a column clear of the funnel's slanted sides. */
function StepLabel({ steps, y = 0, height = 0, index = 0 }: StepLabelProps) {
	const plot = usePlotArea();
	const step = steps[index];
	if (!plot || !step) return null;

	const x = plot.x + plot.width + NAME_GAP_PX;
	const middle = y + height / 2;
	return (
		<g stroke="none">
			<Text {...TEXT} x={x} y={middle} width={ROOM_FOR_NAMES.right - NAME_GAP_PX} verticalAnchor="end">{step.name}</Text>
			<Text {...TEXT} fill="var(--fg-2)" x={x} y={middle + 4} verticalAnchor="start">{step.figure}</Text>
		</g>
	);
}

/** How many remain after each step of a process. */
export default function FunnelPlot({ chart }: PlotProps) {
	const parts = chartParts(chart);
	const first = parts[0]?.value;
	const steps = parts.map((step, index) => ({
		...step,
		fill: chartShade(index, parts.length),
		figure: `${formatFigure(step.value, chart.unit, { isShort: true })}${first ? ` (${formatShare(step.value, first)})` : ''}`,
	}));

	return (
		<FunnelChart margin={ROOM_FOR_NAMES}>
			<Tooltip content={<PartTooltip unit={chart.unit} whole={first} shareName="of the first step" />} />
			<Funnel data={steps} dataKey="value" nameKey="name" lastShapeType="rectangle" {...GAP}>
				<LabelList content={<StepLabel steps={steps} />} />
			</Funnel>
		</FunnelChart>
	);
}
