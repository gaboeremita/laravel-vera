import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { reportChange } from '../../resources/js/utils/reportChange.js';

let events;
const addToast = (text, type) => events.push([type, text]);
const setIsBusy = (isBusy) => events.push(['busy', isBusy]);

beforeEach(() => {
	events = [];
});

test('a change that works is announced and gives what it returned', async () => {
	const saved = await reportChange(addToast, { success: 'Saved', failure: 'Failed to save', setIsBusy }, async () => ({ id: 4 }));

	assert.deepEqual(saved, { id: 4 });
	assert.deepEqual(events, [['busy', true], ['success', 'Saved'], ['busy', false]]);
});

test('a refused change shows the server reason and gives null', async () => {
	const refuse = async () => { throw new Error('The slug is taken'); };

	assert.equal(await reportChange(addToast, { success: 'Saved', failure: 'Failed to save', setIsBusy }, refuse), null);
	assert.deepEqual(events, [['busy', true], ['error', 'The slug is taken'], ['busy', false]]);
});

test('a failure without a reason shows the caller\'s own words', async () => {
	await reportChange(addToast, { failure: 'Failed to save' }, async () => { throw new Error(''); });

	assert.deepEqual(events, [['error', 'Failed to save']]);
});
