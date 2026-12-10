import { useState } from 'react';
import { ExpandableContent, ExpandArrow } from './Expandable.jsx';

export default function CollapsibleSection({ title, initiallyOpen = false, children }) {
	const [isOpen, setIsOpen] = useState(initiallyOpen);

	return (
		<div>
			<button
				type="button"
				onClick={() => setIsOpen(!isOpen)}
				aria-expanded={isOpen}
				className="flex items-center gap-2 cursor-pointer hover:text-accent transition-colors"
			>
				<ExpandArrow isOpen={isOpen} />
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">{title}</span>
			</button>

			<ExpandableContent isOpen={isOpen} className="space-y-3 mt-3">{children}</ExpandableContent>
		</div>
	);
}
