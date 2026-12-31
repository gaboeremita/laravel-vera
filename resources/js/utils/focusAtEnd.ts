/** A ref for a text field that gets the focus, after its text, whenever it appears. */
export function focusAtEnd(field: HTMLInputElement | HTMLTextAreaElement | null): void {
	if (!field) return;
	field.focus();
	field.setSelectionRange(field.value.length, field.value.length);
}
