import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export type TooltipSide = 'top' | 'bottom' | 'left';

interface TooltipProps {
	text: ReactNode;
	side?: TooltipSide;
	children: ReactNode;
}

const GAP = 6;
const SCREEN_MARGIN = 8;

function placeBeside(tooltip: HTMLElement, trigger: HTMLElement, side: TooltipSide) {
	const { width, height } = tooltip.getBoundingClientRect();
	const { left, top, bottom, width: triggerWidth } = trigger.getBoundingClientRect();
	const centered = left + (triggerWidth - width) / 2;
	tooltip.style.left = `${Math.max(SCREEN_MARGIN, Math.min(centered, window.innerWidth - width - SCREEN_MARGIN))}px`;
	const above = top - height - GAP;
	tooltip.style.top = `${side === 'top' && above >= SCREEN_MARGIN ? above : bottom + GAP}px`;
}

/**
 * Shows `text` beside its children while the mouse or the keyboard focus is on
 * them. It is hidden from screen readers, so the children need their own name.
 */
export default function Tooltip({ text, side = 'top', children }: TooltipProps) {
	const [isShown, setIsShown] = useState(false);
	const triggerRef = useRef<HTMLSpanElement>(null);
	const tooltipRef = useRef<HTMLSpanElement>(null);

	useLayoutEffect(() => {
		const tooltip = tooltipRef.current;
		const trigger = triggerRef.current;
		if (!isShown || !tooltip || !trigger) return undefined;
		// A popover is drawn above the whole page, so no panel cuts it off.
		tooltip.showPopover();
		placeBeside(tooltip, trigger, side);
		return () => tooltip.hidePopover();
	}, [isShown, text, side]);

	return (
		<span
			ref={triggerRef}
			onPointerEnter={() => setIsShown(true)}
			onPointerLeave={() => setIsShown(false)}
			onFocus={(event) => { if (event.target.matches(':focus-visible')) setIsShown(true); }}
			onBlur={() => setIsShown(false)}
			className="inline-flex shrink-0 *:disabled:pointer-events-none"
		>
			{children}
			<span ref={tooltipRef} popover="manual" aria-hidden="true" className="pointer-events-none fixed inset-auto m-0 w-max max-w-sm break-words border border-line-1 bg-bg-2 px-2 py-1 text-xs text-fg-1">
				{text}
			</span>
		</span>
	);
}
