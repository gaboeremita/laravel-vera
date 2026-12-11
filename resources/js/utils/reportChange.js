/**
 * Runs a change the user asked for and tells them how it went, with the
 * server's reason when it was refused. `setIsBusy` is true while it runs.
 * Returns what `change` returned, or null when it failed.
 */
export async function reportChange(addToast, { success = null, failure, setIsBusy = null }, change) {
	setIsBusy?.(true);
	try {
		const result = await change();
		if (success) addToast(success, 'success');
		return result;
	} catch (error) {
		addToast(error.message || failure, 'error');
		return null;
	} finally {
		setIsBusy?.(false);
	}
}
