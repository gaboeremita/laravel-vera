import type { ReactNode } from 'react';

interface FieldRowProps {
	title: string;
	hint: ReactNode;
	children: ReactNode;
}

/** A titled row of a settings page: what it is on the left and its fields in two columns on the right, stacked where there is no room. */
export default function FieldRow({ title, hint, children }: FieldRowProps) {
	return (
		<div className="grid gap-x-8 gap-y-3 border-t border-line-1 py-6 @2xl:grid-cols-[11rem_1fr]">
			<div className="space-y-1">
				<h3 className="text-fg-1 text-sm font-medium">{title}</h3>
				<p className="text-fg-3 text-xs">{hint}</p>
			</div>
			<div className="grid gap-x-6 gap-y-4 @md:grid-cols-2">{children}</div>
		</div>
	);
}
