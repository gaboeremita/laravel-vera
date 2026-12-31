interface ChartTooltipProps {
	title: string;
	rows: { name: string; value: string; color?: string }[];
}

/** What a mark stands for. Each row is a value and what it measures, with the color of its series. */
export default function ChartTooltip({ title, rows }: ChartTooltipProps) {
	return (
		<div className="bg-bg-2 border border-line-2 rounded-md shadow-md px-3 py-2 text-xs space-y-1">
			<p className="text-fg-2">{title}</p>
			{rows.map(({ name, value, color }) => (
				<p key={name} className="flex items-center gap-2 text-fg-2">
					{color && <span className="h-0.5 w-3" style={{ background: color }} />}
					<span className="text-fg-1 font-bold">{value}</span>
					{name}
				</p>
			))}
		</div>
	);
}
