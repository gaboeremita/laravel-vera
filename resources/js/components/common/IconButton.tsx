import type { ComponentProps } from 'react';
import Tooltip from './Tooltip.tsx';
import type { TooltipSide } from './Tooltip.tsx';

const COLORS = {
	plain: 'text-fg-3 hover:bg-bg-3 hover:text-accent disabled:opacity-50',
	on: 'bg-accent-soft text-accent disabled:opacity-50',
	primary: 'bg-accent text-accent-fg hover:bg-accent-hover disabled:bg-bg-3 disabled:text-fg-3',
};

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'color'> {
	label: string;
	color?: keyof typeof COLORS;
	tooltipSide?: TooltipSide;
}

/** A round button with only an icon, whose `label` names it and shows as its tooltip. `color` is plain, on or primary. */
export default function IconButton({ label, color = 'plain', tooltipSide = 'top', children, ...button }: IconButtonProps) {
	return (
		<Tooltip text={label} side={tooltipSide}>
			<button type="button" aria-label={label} className={`grid size-7 cursor-pointer place-items-center rounded-full! transition-colors ${COLORS[color]}`} {...button}>
				{children}
			</button>
		</Tooltip>
	);
}
