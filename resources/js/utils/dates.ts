/** Two YYYY-MM-DD dates, each empty until it is picked. */
export interface Period {
	start: string;
	end: string;
}

export const NO_PERIOD: Period = { start: '', end: '' };

/** The day of a timestamp in words, where the user is, such as 1 January 2027. */
export function dayInWords(timestamp: string): string {
	return new Date(timestamp).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** A YYYY-MM-DD date in words, such as 1 January 2027. */
export function dateInWords(date: string): string {
	return dayInWords(`${date}T00:00:00`);
}

export function isBackwards({ start, end }: Period): boolean {
	return start !== '' && end !== '' && end < start;
}
