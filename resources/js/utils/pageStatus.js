const busy = (label) => ({ label, color: 'text-warning', dot: '●', blink: true });

/** What a page's header says it is doing. */
export function pageStatus({ isLoading = false, isSaving = false } = {}) {
	if (isLoading) return busy('LOADING');
	if (isSaving) return busy('SAVING');
	return { label: 'WAITING', color: 'text-info', dot: '●', blink: false };
}
