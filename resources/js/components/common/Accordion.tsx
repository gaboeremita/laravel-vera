import type { ReactNode } from 'react';
import { ExpandableContent, ExpandArrow } from './Expandable.tsx';

interface AccordionProps {
	label?: string;
	title?: string | null;
	collapsed: boolean;
	onToggle: () => void;
	onDelete?: (() => void) | null;
	badge?: ReactNode;
	actions?: ReactNode;
	children?: ReactNode;
	className?: string;
}

/** The title shows while it's closed, and 'Untitled' without one; a null title shows nothing. */
export default function Accordion({ label, title, collapsed, onToggle, onDelete, badge, actions, children, className = '' }: AccordionProps) {
	return (
		<div className={`border border-line-1 ${className}`}>
			<div
				onClick={onToggle}
				className="w-full px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-bg-1 transition-colors"
			>
				<div className="flex items-center gap-3">
					<ExpandArrow isOpen={!collapsed} />
					<span className="text-fg-3 text-[0.65rem] tracking-[0.15em]">{label}</span>
					<span className="text-accent text-sm truncate max-w-md">{collapsed && title !== null ? (title || 'Untitled') : ''}</span>
					{badge}
				</div>
				<div className="flex items-center gap-3" onClick={(event) => event.stopPropagation()}>
					{actions}
					{onDelete && (
						<button type="button" onClick={onDelete} className="text-danger text-[0.7rem] tracking-[0.1em] cursor-pointer transition-colors">
							DELETE
						</button>
					)}
				</div>
			</div>

			<ExpandableContent isOpen={!collapsed} className="pl-8 pr-4 pb-4 space-y-3">{children}</ExpandableContent>
		</div>
	);
}
