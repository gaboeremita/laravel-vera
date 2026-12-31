import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moreOf, withSubagentUpdate } from '../../resources/js/utils/subagents.ts';
import { fromPartial } from './fromPartial.ts';
import type { Subagent } from '../../resources/js/utils/subagents.ts';

test('a late update never takes a finished subagent back to work', () => {
	const subagents = fromPartial<Subagent[]>([{ id: 1, status: 'working', stepCount: 1 }, { id: 2, status: 'done', stepCount: 4 }]);
	assert.deepEqual(withSubagentUpdate(subagents, { id: 1, status: 'working', stepCount: 2 })[0], { id: 1, status: 'working', stepCount: 2 });
	assert.equal(withSubagentUpdate(subagents, { id: 2, status: 'working', stepCount: 3 })[1]?.status, 'done');
});

test('a paused subagent asks for what it ran out of, and can go back to work', () => {
	const paused = fromPartial<Subagent>({ id: 1, status: 'paused', stepCount: 50, limitReached: 'steps', extraSteps: 25, extraMinutes: 15 });
	assert.equal(moreOf(paused), '25 more steps');
	assert.equal(moreOf({ ...paused, limitReached: 'time' }), '15 more minutes');
	assert.equal(moreOf({ ...paused, limitReached: 'attempts' }), 'Try again');
	assert.equal(withSubagentUpdate([paused], { id: 1, status: 'working', stepCount: 51 })[0]?.status, 'working');
});
