const isBlank = (value) => typeof value === 'string' && !value.trim();

function parsedJson(value, label) {
	if (typeof value !== 'string') return value ?? null;
	if (isBlank(value)) return null;
	try {
		return JSON.parse(value);
	} catch {
		throw new Error(`${label} must be valid JSON`);
	}
}

/** Schema fields without the uids the editor uses as React keys. */
export function withoutUids(fields) {
	return fields.map(({ uid: _uid, ...field }) => ({
		...field,
		...(Array.isArray(field.children) ? { children: withoutUids(field.children) } : {}),
	}));
}

/** A voice model's voices, whether saved as a list or being typed one per line. */
export function voiceNames(voices) {
	if (typeof voices !== 'string') return voices ?? [];
	return voices.split('\n').map((voice) => voice.trim()).filter(Boolean);
}

const FIELD_FORMATS = {
	config: (value) => parsedJson(value, 'Config'),
	additional_config: (value) => parsedJson(value, 'Additional Config'),
	config_schema: (value) => withoutUids(value ?? []),
	voices: voiceNames,
};

const SECRET_FIELDS = ['api_key', 'token'];

/**
 * What to send when saving a provider, a model or an MCP server: the given
 * fields, with blank ones cleared. A blank API key or token is left out, which
 * keeps the saved one.
 */
export function savePayload(record, fields) {
	const sent = fields.filter((field) => !SECRET_FIELDS.includes(field) || record[field]);

	return Object.fromEntries(sent.map((field) => {
		if (FIELD_FORMATS[field]) return [field, FIELD_FORMATS[field](record[field])];
		return [field, isBlank(record[field]) ? null : record[field]];
	}));
}
