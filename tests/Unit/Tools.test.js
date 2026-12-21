import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toolsIn, withPickedTools } from '../../resources/js/utils/tools.js';

const tool = (name) => ({ name });
const items = { key: 'items', tools: [tool('give')], groups: [] };
const world = { key: 'world', tools: [], groups: [{ key: 'moving', tools: [tool('go_to'), tool('wander')], groups: [] }, items] };
const groups = [{ key: 'general', tools: [tool('ask_user')], groups: [] }, world];
const office = { key: 'mcp-3', serverId: 3, tools: [tool('read_page'), tool('send_page')], groups: [] };
const serverTools = { 3: { tools: office.tools, picked: ['read_page', 'old_page'] } };

test('unticking a group takes away the tools of every group inside it, from a new assistant who starts with all', () => {
	const changes = withPickedTools({ tools: null, mcpConnections: {} }, toolsIn(world), false, { groups, serverTools });

	assert.deepEqual(changes, { tools: ['ask_user'] });
});

test('ticking a server\'s group keeps the saved tools it no longer lists, and leaves the other tools alone', () => {
	const changes = withPickedTools({ tools: ['go_to'], mcpConnections: { 3: { wanted: true, roleIds: null } } }, toolsIn(office), true, { groups, serverTools });

	assert.deepEqual(changes, { mcpConnections: { 3: { wanted: true, roleIds: null, tools: ['read_page', 'old_page', 'send_page'] } } });
});
