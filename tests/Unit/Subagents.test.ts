import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moreOf, withSubagentUpdate } from '../../resources/js/utils/subagents.ts';
import { fromPartial } from './fromPartial.ts';
import type { Subagent } from '../../resources/js/utils/subagents.ts';

test('a late update never takes a finished subagent back to work', () => {
	const runs = fromPartial<Record<string, Subagent[]>>({ a: [{ id: 1, status: 'working', stepCount: 1 }, { id: 2, status: 'done', stepCount: 4 }] });
	const first = withSubagentUpdate(runs, { id: 1, run: 'a', status: 'working', stepCount: 2 });
	assert.deepEqual(first.a?.[0], { id: 1, status: 'working', stepCount: 2 });
	assert.equal(withSubagentUpdate(runs, { id: 2, run: 'a', status: 'working', stepCount: 3 }).a?.[1]?.status, 'done');
	assert.equal(withSubagentUpdate(runs, { id: 9, run: 'b', status: 'working', stepCount: 3 }), runs);
});

test('a paused subagent asks for what it ran out of, and can go back to work', () => {
	const paused = fromPartial<Subagent>({ id: 1, status: 'paused', stepCount: 50, limitReached: 'steps', extraSteps: 25, extraMinutes: 15 });
	assert.equal(moreOf(paused), '25 more steps');
	assert.equal(moreOf({ ...paused, limitReached: 'time' }), '15 more minutes');
	assert.equal(moreOf({ ...paused, limitReached: 'attempts' }), 'Try again');
	assert.equal(withSubagentUpdate({ a: [paused] }, { id: 1, run: 'a', status: 'working', stepCount: 51 }).a?.[0]?.status, 'working');
});
