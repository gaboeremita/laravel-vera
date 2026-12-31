import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addKey, addListItem, parsePromptJson, removeKey, removeListItem, renameKey, sectionsOrNull, setValue, updateListItem } from '../../resources/js/utils/promptTree.ts';
import type { PromptSections } from '../../resources/js/utils/promptTree.ts';

const appearanceOf = (tree: PromptSections) => tree.appearance as PromptSections;

function makeTree() {
	return { role: 'Guard', appearance: { general: 'Tall', details: ['Scar', 'Coat'] }, goals: ['Keep watch'] };
}

test('sets a value at any depth and leaves the original tree unchanged', () => {
	const tree = makeTree();

	assert.equal(setValue(tree, ['role'], 'Cook').role, 'Cook');
	assert.equal(appearanceOf(setValue(tree, ['appearance', 'general'], 'Short')).general, 'Short');
	assert.deepEqual(tree, makeTree());
});

test('adds an empty value of the chosen type, starting from no prompt at all', () => {
	assert.deepEqual(addKey(null, [], 'role', 'string'), { role: '' });
	assert.deepEqual(addKey(null, [], 'goals', 'list'), { goals: [''] });
	assert.deepEqual(appearanceOf(addKey(makeTree(), ['appearance'], 'voice', 'object')).voice, {});
});

test('keeps the value of a key that is added again', () => {
	assert.equal(addKey(makeTree(), [], 'role', 'list').role, 'Guard');
});

test('does not share the empty value between two keys', () => {
	const tree = addKey(addKey(null, [], 'first', 'object'), [], 'second', 'object');

	assert.deepEqual(addKey(tree, ['first'], 'inner', 'string'), { first: { inner: '' }, second: {} });
	assert.deepEqual(addKey(null, [], 'third', 'object'), { third: {} });
});

test('removes a key at any depth', () => {
	assert.deepEqual(Object.keys(removeKey(makeTree(), ['role'])), ['appearance', 'goals']);
	assert.deepEqual(Object.keys(appearanceOf(removeKey(makeTree(), ['appearance', 'general']))), ['details']);
});

test('renames a key without moving it or losing its value', () => {
	const topLevel = renameKey(makeTree(), ['appearance'], 'looks');
	const nested = renameKey(makeTree(), ['appearance', 'general'], 'summary');

	assert.deepEqual(Object.keys(topLevel), ['role', 'looks', 'goals']);
	assert.deepEqual(topLevel.looks, makeTree().appearance);
	assert.deepEqual(Object.entries(appearanceOf(nested)), [['summary', 'Tall'], ['details', ['Scar', 'Coat']]]);
});

test('keeps both values when a key is renamed to a name already taken', () => {
	assert.deepEqual(renameKey(makeTree(), ['role'], 'goals'), makeTree());
});

test('adds, changes and removes list items', () => {
	assert.deepEqual(addListItem(makeTree(), ['goals']).goals, ['Keep watch', '']);
	assert.deepEqual(appearanceOf(updateListItem(makeTree(), ['appearance', 'details'], 1, 'Hat')).details, ['Scar', 'Hat']);
	assert.deepEqual(appearanceOf(removeListItem(makeTree(), ['appearance', 'details'], 0)).details, ['Coat']);
});

test('treats a prompt without sections as no prompt', () => {
	assert.equal(sectionsOrNull({}), null);
	assert.equal(sectionsOrNull(null), null);
	assert.deepEqual(sectionsOrNull({ role: '' }), { role: '' });
});

test('reads a prompt typed as JSON', () => {
	assert.deepEqual(parsePromptJson('{"role": "Guard"}'), { sections: { role: 'Guard' } });
	assert.deepEqual(parsePromptJson('{}'), { sections: null });
});

test('rejects JSON that is broken or is not an object', () => {
	assert.deepEqual(parsePromptJson('{"role": '), { error: 'Invalid JSON' });
	assert.deepEqual(parsePromptJson(''), { error: 'Invalid JSON' });
	for (const text of ['null', '5', '["a"]']) assert.deepEqual(parsePromptJson(text), { error: 'The prompt must be a JSON object' });
});
