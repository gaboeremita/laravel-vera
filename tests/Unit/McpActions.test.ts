import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestedMcpActions } from '../../resources/js/utils/mcpActions.ts';
import { fromPartial } from './fromPartial.ts';
import type { McpActionRequest } from '../../resources/js/utils/mcpActions.ts';
import type { ToolCall } from '../../resources/js/types/chat.ts';

test('only the tool calls that wait for approval are requests', () => {
	const mcpAction = fromPartial<McpActionRequest>({ id: '12', mcpServerId: 3 });
	assert.deepEqual(requestedMcpActions(fromPartial<ToolCall[]>([{ result: { result: 'Rows' } }, { result: null, error: 'Timed out' }, { result: { mcpAction } }])), [mcpAction]);
	assert.deepEqual(requestedMcpActions(null), []);
});
