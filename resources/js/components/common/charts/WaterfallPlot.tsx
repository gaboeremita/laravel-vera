import { Bar, BarChart, CartesianGrid, LabelList, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { formatFigure, waterfallAxis, waterfallBars } from '../../../utils/charts.ts';
import type { WaterfallBar } from '../../../utils/charts.ts';
import ChartTooltip from './ChartTooltip.tsx';
import { AXIS, GRID, TEXT } from './chartStyles.ts';
import type { HoveredMark, PlotProps } from './chartStyles.ts';

const ROOM_FOR_FIGURES = { top: 8, right: 64, bottom: 0, left: 0 };

function BarTooltip({ active, payload, unit }: HoveredMark<WaterfallBar> & { unit: string | null }) {
	const bar = payload?.[0]?.payload;
	if (!active || !bar) return null;

	const reached = bar.from === null ? [] : [{ name: 'reached', value: formatFigure(bar.to, unit) }];
	return <ChartTooltip title={bar.name} rows={[{ name: '', value: formatFigure(bar.amount, unit), color: bar.fill }, ...reached]} />;
}

/** The steps that lead from one total to another. */
export default function WaterfallPlot({ chart }: PlotProps) {
	const { unit } = chart;
	const { domain, base } = waterfallAxis(chart);
	const spanOf = ({ from, to }: WaterfallBar) => [from ?? base, to].sort((a, b) => a - b);

	return (
		<BarChart data={waterfallBars(chart)} layout="vertical" margin={ROOM_FOR_FIGURES}>
			<CartesianGrid {...GRID} horizontal={false} />
			<XAxis {...AXIS} type="number" domain={domain} tickFormatter={(value: number) => formatFigure(value, unit, { isShort: true })} />
			<YAxis {...AXIS} type="category" dataKey="name" width="auto" interval={0} />
			<Tooltip content={<BarTooltip unit={unit} />} cursor={{ fill: 'var(--bg-2)' }} />
			{domain[0] < 0 && domain[1] > 0 && <ReferenceLine x={0} stroke="var(--border-2)" />}
			<Bar dataKey={spanOf} maxBarSize={20} radius={2}>
				<LabelList {...TEXT} dataKey="amount" position="right" formatter={(amount) => (typeof amount === 'number' ? formatFigure(amount, unit, { isShort: true }) : '')} />
			</Bar>
		</BarChart>
	);
}
