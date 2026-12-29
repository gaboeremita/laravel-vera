/** The state something is in, for the badge of an accordion. */
export default function StatusBadge({ color = 'text-success', children }) {
	return <span className={`${color} text-[0.6rem] tracking-[0.15em] uppercase`}>● {children}</span>;
}
