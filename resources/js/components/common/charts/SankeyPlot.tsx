import { Sankey, Tooltip } from 'recharts';
import { chartColor, chartFlows, formatFigure } from '../../../utils/charts.ts';
import PartTooltip from './PartTooltip.tsx';
import { TEXT } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

const ROOM_FOR_NAMES = { top: 8, right: 160, bottom: 8, left: 8 };

interface FlowNodeProps {
	unit: string | null;
	x?: number;
	y?: number;
	width?: number;
	height?: number;
	payload?: { name: string; value: number };
}

function FlowNode({ unit, x = 0, y = 0, width = 0, height = 0, payload }: FlowNodeProps) {
	if (!payload) return null;

	return (
		<g>
			<rect x={x} y={y} width={width} height={height} rx={2} fill={chartColor(0)} />
			<text {...TEXT} x={x + width + 6} y={y + height / 2} dominantBaseline="central">
				{payload.name} {formatFigure(payload.value, unit, { isShort: true })}
			</text>
		</g>
	);
}

/** Amounts that flow from one group to another, as bands as wide as each amount. */
export default function SankeyPlot({ chart }: PlotProps) {
	const { unit } = chart;

	return (
		<Sankey data={chartFlows(chart)} margin={ROOM_FOR_NAMES} nodePadding={24} node={<FlowNode unit={unit} />} link={{ stroke: 'var(--fg-3)', strokeOpacity: 0.25 }}>
			<Tooltip content={<PartTooltip unit={unit} />} />
		</Sankey>
	);
}
