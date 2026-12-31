import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Dispatch } from '@reduxjs/toolkit';
import { toastShown } from '../../resources/js/store/toasts.ts';
import { reportChange } from '../../resources/js/utils/reportChange.ts';

let events: [name: string, detail: unknown][];
const dispatch: Dispatch = (action) => {
	if (toastShown.match(action)) events.push([action.payload.type, action.payload.message]);
	return action;
};
const setIsBusy = (isBusy: boolean) => events.push(['busy', isBusy]);

beforeEach(() => {
	events = [];
});

test('a change that works is announced and gives what it returned', async () => {
	const saved = await reportChange({ success: 'Saved', failure: 'Failed to save', setIsBusy }, () => Promise.resolve({ id: 4 }))(dispatch);

	assert.deepEqual(saved, { id: 4 });
	assert.deepEqual(events, [['busy', true], ['success', 'Saved'], ['busy', false]]);
});

test('a refused change shows the server reason and gives null', async () => {
	const refuse = () => Promise.reject(new Error('The slug is taken'));

	assert.equal(await reportChange({ success: 'Saved', failure: 'Failed to save', setIsBusy }, refuse)(dispatch), null);
	assert.deepEqual(events, [['busy', true], ['error', 'The slug is taken'], ['busy', false]]);
});

test('a failure without a reason shows the caller\'s own words', async () => {
	await reportChange({ failure: 'Failed to save' }, () => Promise.reject(new Error('')))(dispatch);

	assert.deepEqual(events, [['error', 'Failed to save']]);
});
