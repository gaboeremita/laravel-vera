import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export default function CollapsibleSection({ title, initiallyOpen = false, children }) {
	const [isOpen, setIsOpen] = useState(initiallyOpen);

	return (
		<div>
			<button
				type="button"
				onClick={() => setIsOpen(!isOpen)}
				className="flex items-center gap-2 cursor-pointer hover:text-accent transition-colors"
			>
				<motion.span
					animate={{ rotate: isOpen ? 90 : 0 }}
					transition={{ duration: 0.2 }}
					className="text-fg-3 text-xs"
				>
					▶
				</motion.span>
				<span className="text-fg-3 text-[0.65rem] tracking-[0.15em] uppercase">{title}</span>
			</button>

			<AnimatePresence initial={false}>
				{isOpen && (
					<motion.div
						initial={{ height: 0, opacity: 0 }}
						animate={{ height: 'auto', opacity: 1 }}
						exit={{ height: 0, opacity: 0 }}
						transition={{ duration: 0.2, ease: 'easeOut' }}
						style={{ overflow: 'hidden' }}
					>
						<div className="space-y-3 mt-3">{children}</div>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
