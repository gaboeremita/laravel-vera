const LANGUAGES = { sql: 'sql', code: 'python' };

const isPlain = (value) => value === null || typeof value !== 'object';
const isFlatRecord = (value) => !isPlain(value) && !Array.isArray(value) && Object.values(value).every(isPlain);

/** A value in one piece of text. */
export function inWords(value) {
	if (value === null || value === undefined || value === '') return '—';
	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Tools often return their data as a text of JSON. */
function parsed(value) {
	if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
	try {
		return JSON.parse(value);
	} catch {
		return value;
	}
}

const asText = (text) => ({ kind: 'text', text, isLong: text.includes('\n') });

function readableList(list) {
	if (list.every(isPlain)) return asText(list.map(inWords).join(', ') || '—');
	if (list.every(isFlatRecord)) return { kind: 'table', columns: [...new Set(list.flatMap(Object.keys))], rows: list, fields: [] };
	return { kind: 'code', language: 'json', text: JSON.stringify(list, null, 2) };
}

const fieldsOf = (record) => Object.entries(record).map(([name, value]) => ({ name, content: readable(value, name) }));

/**
 * How to show what a tool was given or returned: as text, as code, as a table
 * with the fields that came with it, or as fields. A field's `name` tells
 * whether it holds code.
 */
export function readable(value, name) {
	if (LANGUAGES[name] && typeof value === 'string') return { kind: 'code', language: LANGUAGES[name], text: value };

	const data = parsed(value);
	if (isPlain(data)) return asText(inWords(data));
	if (Array.isArray(data)) return readableList(data);

	const { columns, rows, ...rest } = data;
	return Array.isArray(columns) && Array.isArray(rows)
		? { kind: 'table', columns, rows, fields: fieldsOf(rest) }
		: { kind: 'fields', fields: fieldsOf(data) };
}

/** What tells one call of a tool from another, in a line: the short values it was given. */
export function requestSummary(request) {
	return Object.entries(request ?? {})
		.filter(([, value]) => typeof value !== 'boolean')
		.map(([name, value]) => readable(value, name))
		.filter(({ kind, isLong }) => kind === 'text' && !isLong)
		.map(({ text }) => text)
		.join(' · ');
}
