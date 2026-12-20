import { formatFigure, formatShare } from '../../../utils/charts.js';
import ChartTooltip from './ChartTooltip.jsx';

/** The figure of one part and, given the whole, its share. */
export default function PartTooltip({ active, payload, unit, whole, shareName }) {
	const part = payload?.[0];
	if (!active || !part) return null;

	const { name = part.name, value = part.value, fill } = part.payload ?? {};
	return <ChartTooltip title={name} rows={[{ name: '', value: formatFigure(value, unit), color: fill }, ...(whole ? [{ name: shareName, value: formatShare(value, whole) }] : [])]} />;
}
