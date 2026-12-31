import { Tooltip, Treemap } from 'recharts';
import { chartTree, formatFigure, partsTotal } from '../../../utils/charts.ts';
import PartTooltip from './PartTooltip.tsx';
import { GAP, TEXT } from './chartStyles.ts';
import type { PlotProps } from './chartStyles.ts';

const LETTER_WIDTH_PX = 7;
const LINE_HEIGHT_PX = 16;

interface TileProps {
	unit: string | null;
	x?: number;
	y?: number;
	width?: number;
	height?: number;
	name?: string;
	value?: number;
	fill?: string;
	children?: unknown[] | null;
}

function Tile({ unit, x = 0, y = 0, width = 0, height = 0, name, value = 0, fill, children }: TileProps) {
	if (children?.length || !name) return null;

	const lines = [name, formatFigure(value, unit, { isShort: true })].filter((line, index) => line.length * LETTER_WIDTH_PX < width - 12 && (index + 1) * LINE_HEIGHT_PX < height - 8);
	return (
		<g>
			<rect x={x} y={y} width={width} height={height} rx={4} fill={fill} fillOpacity={0.55} {...GAP} />
			{lines.map((line, index) => <text key={line} {...TEXT} x={x + 8} y={y + 4 + (index + 1) * LINE_HEIGHT_PX}>{line}</text>)}
		</g>
	);
}

/** How a total splits into many parts, with the parts of a group together and in its color. Without groups, the color fades from the largest part to the smallest. */
export default function TreemapPlot({ chart }: PlotProps) {
	const { unit } = chart;
	const tree = chartTree(chart);
	const total = partsTotal(tree.flatMap((node) => ('children' in node ? node.children : node)));

	return (
		<Treemap data={tree.map((node) => ('children' in node ? { ...node, children: node.children.map((part) => ({ ...part })) } : { ...node }))} content={<Tile unit={unit} />} isAnimationActive={false}>
			<Tooltip content={<PartTooltip unit={unit} whole={total} shareName="of the total" />} />
		</Treemap>
	);
}
