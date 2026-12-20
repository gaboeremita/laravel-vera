export const NO_PERIOD = { start: '', end: '' };

/** A YYYY-MM-DD date in words, such as 1 January 2027. */
export function dateInWords(date) {
	return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function isBackwards({ start, end }) {
	return start !== '' && end !== '' && end < start;
}
