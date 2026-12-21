import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withSubagentUpdate } from '../../resources/js/utils/subagents.js';

test('a late update never takes a finished subagent back to work', () => {
	const runs = { a: [{ id: 1, status: 'working', stepCount: 1 }, { id: 2, status: 'done', stepCount: 4 }] };
	const first = withSubagentUpdate(runs, { id: 1, run: 'a', status: 'working', stepCount: 2 });
	assert.deepEqual(first.a[0], { id: 1, status: 'working', stepCount: 2 });
	assert.equal(withSubagentUpdate(runs, { id: 2, run: 'a', status: 'working', stepCount: 3 }).a[1].status, 'done');
	assert.equal(withSubagentUpdate(runs, { id: 9, run: 'b', status: 'working', stepCount: 3 }), runs);
});
