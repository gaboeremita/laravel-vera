import type { AddToast } from '../../hooks/useToast.ts';

/** A marker of an environment file the server couldn't read, and why. */
export interface LayoutWarning {
	node: string;
	reason: string;
}

export function reportLayoutWarnings(warnings: LayoutWarning[] | null | undefined, addToast: AddToast): void {
	if (!warnings?.length) return;
	const details = warnings.map(({ node, reason }) => `${node}: ${reason}`).join('; ');
	addToast(`Some environment markers were skipped — ${details}`, 'error');
}
