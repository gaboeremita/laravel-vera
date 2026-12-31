import type { ReactNode } from 'react';

interface FormSectionProps {
	title: string;
	hint?: ReactNode;
	children: ReactNode;
}

export default function FormSection({ title, hint, children }: FormSectionProps) {
	return (
		<section className="space-y-4 border-t border-line-1 pt-8 first:border-t-0 first:pt-0">
			<div className="space-y-1">
				<h2 className="text-fg-1 text-lg font-semibold tracking-[0.02em]">{title}</h2>
				{hint && <p className="text-fg-3 text-xs">{hint}</p>}
			</div>
			{children}
		</section>
	);
}
