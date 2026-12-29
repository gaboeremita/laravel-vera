import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changedColumnsFirst, describeChange } from '../../resources/js/utils/changeRequests.js';

test('a change says how many rows it changes and where', () => {
	assert.equal(describeChange({ table: 'sales.store', inserted: 0, updated: 1200, deleted: 0 }), `Updates ${(1200).toLocaleString()} rows in sales.store`);
	assert.equal(describeChange({ table: 'sales.store', inserted: 1, updated: 2, deleted: 0 }), 'Inserts 1 row, updates 2 rows in sales.store');
});

test('the columns an update changes come before the rest', () => {
	assert.deepEqual(changedColumnsFirst([{ before: { id: 1, price: 2 }, after: { id: 1, price: 3 } }]), ['price', 'id']);
	assert.deepEqual(changedColumnsFirst([{ before: null, after: { id: 1, price: 3 } }]), ['id', 'price']);
});
