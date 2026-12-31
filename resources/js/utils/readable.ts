export type DataRow = Record<string, unknown>;

interface TextContent {
	kind: 'text';
	text: string;
	isLong: boolean;
}

interface CodeContent {
	kind: 'code';
	language: string;
	text: string;
}

interface TableContent {
	kind: 'table';
	columns: string[];
	rows: DataRow[];
	fields: ReadableField[];
}

interface FieldsContent {
	kind: 'fields';
	fields: ReadableField[];
}

export type ReadableContent = TextContent | CodeContent | TableContent | FieldsContent;

export interface ReadableField {
	name: string;
	content: ReadableContent;
}

const LANGUAGES: Record<string, string> = { sql: 'sql', code: 'python' };

type PlainValue = string | number | boolean | null | undefined;

const isPlain = (value: unknown): value is PlainValue => value === null || typeof value !== 'object';
const isFlatRecord = (value: unknown): value is DataRow => typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every(isPlain);

/** A value in one piece of text. */
export function inWords(value: unknown): string {
	if (value === null || value === undefined || value === '') return '—';
	return isPlain(value) ? String(value) : JSON.stringify(value);
}

/** Tools often return their data as a text of JSON. */
function parsed(value: unknown): unknown {
	if (typeof value !== 'string' || !/^\s*[[{]/.test(value)) return value;
	try {
		return JSON.parse(value) as unknown;
	} catch {
		return value;
	}
}

const asText = (text: string): TextContent => ({ kind: 'text', text, isLong: text.includes('\n') });

function readableList(list: unknown[]): ReadableContent {
	if (list.every(isPlain)) return asText(list.map(inWords).join(', ') || '—');
	if (list.every(isFlatRecord)) return { kind: 'table', columns: [...new Set(list.flatMap((row) => Object.keys(row)))], rows: list, fields: [] };
	return { kind: 'code', language: 'json', text: JSON.stringify(list, null, 2) };
}

const fieldsOf = (record: object): ReadableField[] => Object.entries(record).map(([name, value]) => ({ name, content: readable(value, name) }));

/**
 * How to show what a tool was given or returned: as text, as code, as a table
 * with the fields that came with it, or as fields. A field's `name` tells
 * whether it holds code.
 */
export function readable(value: unknown, name = ''): ReadableContent {
	const language = LANGUAGES[name];
	if (language && typeof value === 'string') return { kind: 'code', language, text: value };

	const data = parsed(value);
	if (data === null || typeof data !== 'object') return asText(inWords(data));
	if (Array.isArray(data)) return readableList(data);

	const { columns, rows, ...rest } = data as DataRow;
	return Array.isArray(columns) && Array.isArray(rows)
		? { kind: 'table', columns: columns as string[], rows: rows as DataRow[], fields: fieldsOf(rest) }
		: { kind: 'fields', fields: fieldsOf(data) };
}

/** What tells one call of a tool from another, in a line: the short values it was given. */
export function requestSummary(request: object | null | undefined): string {
	return Object.entries(request ?? {})
		.filter(([, value]) => typeof value !== 'boolean')
		.map(([name, value]) => readable(value, name))
		.filter((content) => content.kind === 'text')
		.filter(({ isLong }) => !isLong)
		.map(({ text }) => text)
		.join(' · ');
}
