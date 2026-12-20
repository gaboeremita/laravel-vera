/** A ref for a text field that gets the focus, after its text, whenever it appears. */
export function focusAtEnd(field) {
	if (!field) return;
	field.focus();
	field.setSelectionRange(field.value.length, field.value.length);
}
