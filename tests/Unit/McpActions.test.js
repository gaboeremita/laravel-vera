import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestedMcpActions } from '../../resources/js/utils/mcpActions.js';

test('only the tool calls that wait for approval are requests', () => {
	const mcpAction = { id: '12', mcpServerId: 3 };
	assert.deepEqual(requestedMcpActions([{ result: { result: 'Rows' } }, { result: null, error: 'Timed out' }, { result: { mcpAction } }]), [mcpAction]);
	assert.deepEqual(requestedMcpActions(null), []);
});
