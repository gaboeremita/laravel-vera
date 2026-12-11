import { AnimatePresence, motion } from 'framer-motion';

/** The arrow of something that opens and closes. */
export function ExpandArrow({ isOpen }) {
	return (
		<motion.span animate={{ rotate: isOpen ? 90 : 0 }} transition={{ duration: 0.2 }} className="text-fg-3 text-xs">
			▶
		</motion.span>
	);
}

/** What shows while something is open, sliding in and out. */
export function ExpandableContent({ isOpen, className, children }) {
	return (
		<AnimatePresence initial={false}>
			{isOpen && (
				<motion.div
					initial={{ height: 0, opacity: 0 }}
					animate={{ height: 'auto', opacity: 1 }}
					exit={{ height: 0, opacity: 0 }}
					transition={{ duration: 0.2, ease: 'easeOut' }}
					style={{ overflow: 'hidden' }}
				>
					<div className={className}>{children}</div>
				</motion.div>
			)}
		</AnimatePresence>
	);
}
