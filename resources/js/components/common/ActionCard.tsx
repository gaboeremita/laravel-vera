import { useState } from 'react';
import type { ReactNode } from 'react';
import Accordion from './Accordion.tsx';
import StatusBadge from './StatusBadge.tsx';

interface ActionCardProps {
	label: string;
	title: string;
	description?: ReactNode;
	status: { label: string; color?: string };
	error?: ReactNode;
	initiallyCollapsed?: boolean;
	buttons?: ReactNode;
	children?: ReactNode;
}

/** Something the user can act on in the chat: what it is, its state, its details and the buttons that act on it. */
export default function ActionCard({ label, title, description, status, error, initiallyCollapsed = false, buttons, children }: ActionCardProps) {
	const [collapsed, setCollapsed] = useState(initiallyCollapsed);

	return (
		<Accordion
			label={label}
			title={title}
			collapsed={collapsed}
			onToggle={() => setCollapsed((current) => !current)}
			badge={<span aria-live="polite"><StatusBadge color={status.color}>{status.label}</StatusBadge></span>}
		>
			<p className="text-fg-1 text-sm">{title}</p>
			{description && <p className="text-fg-2 text-xs">{description}</p>}
			{error && <p role="alert" className="text-danger text-xs">{error}</p>}
			{children}
			{buttons && <div className="flex items-center gap-3">{buttons}</div>}
		</Accordion>
	);
}
