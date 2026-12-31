import { formatFigure, formatShare } from '../../../utils/charts.ts';
import type { ChartPart } from '../../../utils/charts.ts';
import ChartTooltip from './ChartTooltip.tsx';
import type { HoveredMark } from './chartStyles.ts';

interface PartTooltipProps extends HoveredMark<Partial<ChartPart>> {
	unit: string | null;
	whole?: number;
	shareName?: string;
}

/** The figure of one part and, given the whole, its share. */
export default function PartTooltip({ active, payload, unit, whole, shareName = '' }: PartTooltipProps) {
	const part = payload?.[0];
	if (!active || !part) return null;

	const { name = part.name ?? '', value = part.value ?? 0, fill } = part.payload ?? {};
	return <ChartTooltip title={name} rows={[{ name: '', value: formatFigure(value, unit), color: fill }, ...(whole ? [{ name: shareName, value: formatShare(value, whole) }] : [])]} />;
}
