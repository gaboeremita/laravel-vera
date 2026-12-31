type RecordFields = Record<string, unknown>;

export type SchemaFieldType = 'string' | 'integer' | 'float' | 'boolean' | 'enum' | 'object';

/** A field of a config schema while it is edited, with the editor's React key. */
export interface EditedSchemaField {
	uid?: string;
	name: string;
	type?: SchemaFieldType;
	required?: boolean;
	section?: 'primary' | 'advanced';
	default?: string | number | boolean | null;
	min?: number;
	max?: number;
	step?: number;
	options?: string[];
	children?: EditedSchemaField[];
}

const isBlank = (value: unknown) => typeof value === 'string' && !value.trim();

function parsedJson(value: unknown, label: string): unknown {
	if (typeof value !== 'string') return value ?? null;
	if (isBlank(value)) return null;
	try {
		return JSON.parse(value);
	} catch {
		throw new Error(`${label} must be valid JSON`);
	}
}

/** Schema fields without the uids the editor uses as React keys. */
export function withoutUids(fields: EditedSchemaField[]): EditedSchemaField[] {
	return fields.map(({ uid: _uid, ...field }) => ({
		...field,
		...(Array.isArray(field.children) ? { children: withoutUids(field.children) } : {}),
	}));
}

/** The settings a config holds by name. One that isn't an object, such as text being typed, holds none. */
export function settingsOf(config: unknown): RecordFields {
	return typeof config === 'object' && config ? { ...config } : {};
}

/** A voice model's voices, whether saved as a list or being typed one per line. */
export function voiceNames(voices: string | string[] | null | undefined): string[] {
	if (typeof voices !== 'string') return voices ?? [];
	return voices.split('\n').map((voice) => voice.trim()).filter(Boolean);
}

const FIELD_FORMATS: Record<string, (value: unknown) => unknown> = {
	config: (value) => parsedJson(value, 'Config'),
	additional_config: (value) => parsedJson(value, 'Additional Config'),
	config_schema: (value) => withoutUids((value ?? []) as EditedSchemaField[]),
	voices: (value) => voiceNames(value as string | string[] | null | undefined),
};

const SECRET_FIELDS = ['api_key', 'token'];

/**
 * What to send when saving a provider, a model or an MCP server: the given
 * fields, with blank ones cleared. A blank API key or token is left out, which
 * keeps the saved one.
 */
export function savePayload(record: RecordFields, fields: string[]): RecordFields {
	const sent = fields.filter((field) => !SECRET_FIELDS.includes(field) || record[field]);

	return Object.fromEntries(sent.map((field) => {
		const format = FIELD_FORMATS[field];
		if (format) return [field, format(record[field])];
		return [field, isBlank(record[field]) ? null : record[field]];
	}));
}
