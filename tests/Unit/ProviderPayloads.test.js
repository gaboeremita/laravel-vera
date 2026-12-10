import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savePayload, voiceNames } from '../../resources/js/utils/providerPayloads.js';

test('sends only the fields of the type, with blank ones cleared', () => {
	const model = { id: 4, uid: 'a', saving: false, name: 'Gemma', thinking_key: '', supports_tools: false };

	assert.deepEqual(savePayload(model, ['name', 'thinking_key', 'supports_tools']), { name: 'Gemma', thinking_key: null, supports_tools: false });
});

test('leaves a blank API key out so the saved one is kept', () => {
	assert.deepEqual(savePayload({ name: 'OpenRouter', api_key: '' }, ['name', 'api_key']), { name: 'OpenRouter' });
	assert.deepEqual(savePayload({ name: 'OpenRouter', api_key: 'key' }, ['name', 'api_key']), { name: 'OpenRouter', api_key: 'key' });
});

test('clears an emptied config and reads a typed one', () => {
	assert.deepEqual(savePayload({ config: ' ', additional_config: '{"top_p": 1}' }, ['config', 'additional_config']), { config: null, additional_config: { top_p: 1 } });
});

test('names the field that holds invalid JSON', () => {
	assert.throws(() => savePayload({ additional_config: '{oops' }, ['additional_config']), { message: 'Additional Config must be valid JSON' });
});

test('drops the editor ids from a schema at every level', () => {
	const schema = [{ uid: 'a', name: 'reasoning', children: [{ uid: 'b', name: 'effort' }] }];

	assert.deepEqual(savePayload({ config_schema: schema }, ['config_schema']), { config_schema: [{ name: 'reasoning', children: [{ name: 'effort' }] }] });
});

test('reads voices typed one per line, and a saved list as it is', () => {
	assert.deepEqual(voiceNames('tara\n leo \n'), ['tara', 'leo']);
	assert.deepEqual(voiceNames(['tara']), ['tara']);
});
