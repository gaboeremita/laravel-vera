import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasFailed, startingToolNames, toolCallText, toolsIn, withPickedTools } from '../../resources/js/utils/tools.ts';
import { fromPartial } from './fromPartial.ts';
import type { PickableTool, ToolGroup, ToolsByServer } from '../../resources/js/utils/tools.ts';

const tool = (name: string) => fromPartial<PickableTool>({ name });
const skill = tool('close-the-month');
const items = fromPartial<ToolGroup>({ key: 'items', tools: [tool('give')], groups: [] });
const world = fromPartial<ToolGroup>({ key: 'world', npcsStartWithIt: true, tools: [], groups: [{ key: 'moving', tools: [tool('go_to'), tool('wander')], groups: [] }, items] });
const groups = fromPartial<ToolGroup[]>([{ key: 'general', npcsStartWithIt: false, tools: [tool('ask_user')], groups: [] }, world]);
const office = fromPartial<ToolGroup>({ key: 'mcp-3', serverId: 3, tools: [tool('read_page'), tool('send_page')], groups: [] });
const serverTools: ToolsByServer = { 3: { tools: office.tools, skills: [skill], picked: { tools: ['read_page', 'old_page'], skills: [] } } };

test('unticking a group takes away its tools, from a new NPC who starts with them', () => {
	const changes = withPickedTools({ tools: null, mcpConnections: {} }, toolsIn(items), false, { startingTools: startingToolNames(groups, true), serverTools });

	assert.deepEqual(changes, { tools: ['go_to', 'wander'] });
});

test('ticking a server\'s group keeps the saved tools it no longer lists, and leaves the other tools alone', () => {
	const changes = withPickedTools({ tools: ['go_to'], mcpConnections: { 3: { wanted: true, roleIds: null } } }, toolsIn(office), true, { startingTools: [], serverTools });

	assert.deepEqual(changes, { mcpConnections: { 3: { wanted: true, roleIds: null, tools: ['read_page', 'old_page', 'send_page'] } } });
});

test('ticking a skill of a server leaves its tools as they were', () => {
	const skills = fromPartial<ToolGroup>({ key: 'mcp-3-skills', serverId: 3, kind: 'skills', tools: [skill], groups: [] });

	const changes = withPickedTools({ tools: [], mcpConnections: { 3: { wanted: true, roleIds: null } } }, toolsIn(skills), true, { startingTools: [], serverTools });

	assert.deepEqual(changes, { mcpConnections: { 3: { wanted: true, roleIds: null, skills: ['close-the-month'] } } });
});

test('a call is told in words, without the server of its tool', () => {
	assert.equal(toolCallText({ name: 'my_company__query_measures', isRunning: true }, 'Clara'), 'Clara is calling query measures…');
	assert.equal(toolCallText({ name: 'notion__search-pages', isRunning: false }, 'Clara'), 'Clara called search pages');
	assert.equal(toolCallText({ name: 'run_program' }, 'Clara'), 'Clara called run program');
});

test('a call failed when it or its result says so', () => {
	assert.deepEqual([{ error: 'Timed out', result: null }, { error: null, result: { error: 'No such table' } }, { error: null, result: { rows: [] } }, { error: null }].map(hasFailed), [true, true, false, false]);
});
