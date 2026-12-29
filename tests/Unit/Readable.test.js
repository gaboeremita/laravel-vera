import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readable, requestSummary } from '../../resources/js/utils/readable.js';

test('rows a tool returned as text become a table, with what came with them below', () => {
	const result = JSON.stringify({ columns: ['area'], rows: [{ area: 'North' }], rowCount: 1, sql: 'SELECT area\nFROM shops' });

	assert.deepEqual(readable(result), {
		kind: 'table',
		columns: ['area'],
		rows: [{ area: 'North' }],
		fields: [
			{ name: 'rowCount', content: { kind: 'text', text: '1', isLong: false } },
			{ name: 'sql', content: { kind: 'code', language: 'sql', text: 'SELECT area\nFROM shops' } },
		],
	});
});

test('text stays as it was written, also when it only looks like data', () => {
	for (const text of ['Open daily\nExcept on Sunday', '[1] Opening hours', '42', 'null']) {
		assert.deepEqual([readable(text).kind, readable(text).text], ['text', text]);
	}
});

test('a program stays code when it starts like data', () => {
	assert.deepEqual(readable({ code: '[1, 2]' }).fields, [{ name: 'code', content: { kind: 'code', language: 'python', text: '[1, 2]' } }]);
});

test('a list is words, a table or JSON, depending on what it holds', () => {
	assert.equal(readable(['units', 'orders']).text, 'units, orders');
	assert.deepEqual(readable([{ title: 'Goals' }, { title: 'Plan', page: 2 }]).columns, ['title', 'page']);
	assert.equal(readable([{ options: [{ label: 'Yes' }] }]).language, 'json');
	assert.equal(readable([]).text, '—');
});

test('a request is told in a line by its short values', () => {
	const request = { dataset: 'sales', measures: ['units', 'orders'], order: { measure: 'units' }, show_values: true, sql: 'SELECT 1', note: 'One\nTwo' };

	assert.equal(requestSummary(request), 'sales · units, orders');
	assert.deepEqual([requestSummary([]), requestSummary(undefined)], ['', '']);
});
