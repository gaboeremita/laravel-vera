export const NO_PERIOD = { start: '', end: '' };

/** The day of a timestamp in words, where the user is, such as 1 January 2027. */
export function dayInWords(timestamp) {
	return new Date(timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** A YYYY-MM-DD date in words, such as 1 January 2027. */
export function dateInWords(date) {
	return dayInWords(`${date}T00:00:00`);
}

export function isBackwards({ start, end }) {
	return start !== '' && end !== '' && end < start;
}
