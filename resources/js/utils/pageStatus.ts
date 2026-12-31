export interface PageStatus {
	label: string;
	color: string;
	dot: string;
	blink: boolean;
}

const busy = (label: string): PageStatus => ({ label, color: 'text-warning', dot: '●', blink: true });

/** What a page's header says it is doing. */
export function pageStatus({ isLoading = false, isSaving = false }: { isLoading?: boolean; isSaving?: boolean } = {}): PageStatus {
	if (isLoading) return busy('LOADING');
	if (isSaving) return busy('SAVING');
	return { label: 'WAITING', color: 'text-info', dot: '●', blink: false };
}
