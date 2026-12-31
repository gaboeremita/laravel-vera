import type { ReactNode } from 'react';

interface FieldBoxProps {
	before?: ReactNode;
	after?: ReactNode;
	children: ReactNode;
}

/** A box drawn like the other fields around a FIELD_IN_BOX field and the buttons `before` and `after` it, which stay at the bottom as the field grows. */
export default function FieldBox({ before = null, after = null, children }: FieldBoxProps) {
	return (
		<div className="flex items-end gap-1 rounded-3xl border border-line-1 bg-bg-1 p-1 transition-colors has-[input:focus,textarea:focus]:border-accent/50">
			{before && <div className="flex h-7 shrink-0 items-center gap-1">{before}</div>}
			<div className="min-w-0 flex-1">{children}</div>
			{after && <div className="flex h-7 shrink-0 items-center gap-1">{after}</div>}
		</div>
	);
}
