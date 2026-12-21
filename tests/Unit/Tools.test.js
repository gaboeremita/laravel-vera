import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startingToolNames, toolsIn, withPickedTools } from '../../resources/js/utils/tools.js';

const tool = (name) => ({ name });
const items = { key: 'items', tools: [tool('give')], groups: [] };
const world = { key: 'world', npcsStartWithIt: true, tools: [], groups: [{ key: 'moving', tools: [tool('go_to'), tool('wander')], groups: [] }, items] };
const groups = [{ key: 'general', npcsStartWithIt: false, tools: [tool('ask_user')], groups: [] }, world];
const office = { key: 'mcp-3', serverId: 3, tools: [tool('read_page'), tool('send_page')], groups: [] };
const serverTools = { 3: { tools: office.tools, picked: ['read_page', 'old_page'] } };

test('unticking a group takes away its tools, from a new NPC who starts with them', () => {
	const changes = withPickedTools({ tools: null, mcpConnections: {} }, toolsIn(items), false, { startingTools: startingToolNames(groups, true), serverTools });

	assert.deepEqual(changes, { tools: ['go_to', 'wander'] });
});

test('ticking a server\'s group keeps the saved tools it no longer lists, and leaves the other tools alone', () => {
	const changes = withPickedTools({ tools: ['go_to'], mcpConnections: { 3: { wanted: true, roleIds: null } } }, toolsIn(office), true, { startingTools: [], serverTools });

	assert.deepEqual(changes, { mcpConnections: { 3: { wanted: true, roleIds: null, tools: ['read_page', 'old_page', 'send_page'] } } });
});
