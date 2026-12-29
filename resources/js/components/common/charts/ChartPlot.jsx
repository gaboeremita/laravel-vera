import { ResponsiveContainer, Symbols } from 'recharts';
import { chartLegend } from '../../../utils/charts.js';
import DotPlot from './DotPlot.jsx';
import FunnelPlot from './FunnelPlot.jsx';
import PiePlot from './PiePlot.jsx';
import RadarPlot from './RadarPlot.jsx';
import RadialPlot from './RadialPlot.jsx';
import SankeyPlot from './SankeyPlot.jsx';
import SeriesPlot from './SeriesPlot.jsx';
import SunburstPlot from './SunburstPlot.jsx';
import TreemapPlot from './TreemapPlot.jsx';
import WaterfallPlot from './WaterfallPlot.jsx';
import { dotShape } from './chartStyles.js';

const PLOTS = {
	line: SeriesPlot,
	bar: SeriesPlot,
	area: SeriesPlot,
	combo: SeriesPlot,
	waterfall: WaterfallPlot,
	scatter: DotPlot,
	bubble: DotPlot,
	pie: PiePlot,
	donut: PiePlot,
	funnel: FunnelPlot,
	treemap: TreemapPlot,
	sunburst: SunburstPlot,
	radar: RadarPlot,
	radial_bar: RadialPlot,
	sankey: SankeyPlot,
};

/** Recharts makes a chart focusable for the keyboard. A click would focus it too, and draw the browser's outline around it. */
function keepFocus(event) {
	event.preventDefault();
}

function ChartLegend({ chart }) {
	return (
		<ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-fg-2">
			{chartLegend(chart).map(({ name, figure, color }, index) => (
				<li key={name} className="flex items-center gap-2">
					<svg className="size-3 shrink-0" aria-hidden="true"><Symbols cx={6} cy={6} type={dotShape(chart.type, index)} size={64} fill={color} /></svg>
					{name}
					{figure && <span className="text-fg-1">{figure}</span>}
				</li>
			))}
		</ul>
	);
}

/** The drawing of a Chart. It brings the chart library with it, so load it lazily. */
export default function ChartPlot({ chart, height, print = false }) {
	const Plot = PLOTS[chart.type];

	return (
		<>
			<div onMouseDown={keepFocus}>
				<ResponsiveContainer width="100%" height={height}>
					<Plot chart={chart} print={print} />
				</ResponsiveContainer>
			</div>
			<ChartLegend chart={chart} />
		</>
	);
}
