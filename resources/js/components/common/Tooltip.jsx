import { useLayoutEffect, useRef, useState } from 'react';

const GAP = 6;
const SCREEN_MARGIN = 8;

function placeBeside(tooltip, trigger, side) {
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
export default function Tooltip({ text, side = 'top', children }) {
	const [isShown, setIsShown] = useState(false);
	const triggerRef = useRef(null);
	const tooltipRef = useRef(null);

	useLayoutEffect(() => {
		if (!isShown) return undefined;
		const tooltip = tooltipRef.current;
		// A popover is drawn above the whole page, so no panel cuts it off.
		tooltip.showPopover();
		placeBeside(tooltip, triggerRef.current, side);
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
