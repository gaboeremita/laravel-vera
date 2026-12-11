/**
 * Edits to a prompt: an object of named sections, where each value is a text, a
 * list of texts or another object. `path` is the keys that lead to a value, such
 * as ['appearance', 'general']. Every edit returns a new tree.
 */

const EMPTY_VALUES = { string: '', list: [''], object: {} };

function nodeAt(tree, path) {
	return path.reduce((node, key) => node[key], tree);
}

function edit(tree, path, change) {
	const updated = structuredClone(tree ?? {});
	change(nodeAt(updated, path));
	return updated;
}

function splitPath(path) {
	return { parentPath: path.slice(0, -1), key: path.at(-1) };
}

export function setValue(tree, path, value) {
	const { parentPath, key } = splitPath(path);
	return edit(tree, parentPath, (parent) => { parent[key] = value; });
}

/** Adds an empty value. A key that is already taken keeps its value. */
export function addKey(tree, parentPath, key, type) {
	return edit(tree, parentPath, (parent) => {
		if (!Object.hasOwn(parent, key)) parent[key] = structuredClone(EMPTY_VALUES[type]);
	});
}

export function removeKey(tree, path) {
	const { parentPath, key } = splitPath(path);
	return edit(tree, parentPath, (parent) => { delete parent[key]; });
}

/** Renames a key in place, so the order stays the same. A name that is already taken changes nothing. */
export function renameKey(tree, path, newKey) {
	const { parentPath, key } = splitPath(path);
	const parent = nodeAt(tree, parentPath);
	if (Object.hasOwn(parent, newKey)) return tree;

	const renamed = Object.fromEntries(Object.entries(parent).map(([name, value]) => [name === key ? newKey : name, value]));

	return parentPath.length === 0 ? renamed : setValue(tree, parentPath, renamed);
}

export function addListItem(tree, path) {
	return edit(tree, path, (list) => { list.push(''); });
}

export function removeListItem(tree, path, index) {
	return edit(tree, path, (list) => { list.splice(index, 1); });
}

export function updateListItem(tree, path, index, value) {
	return edit(tree, path, (list) => { list[index] = value; });
}

/** A prompt without sections is stored as null. */
export function sectionsOrNull(tree) {
	return tree && Object.keys(tree).length > 0 ? tree : null;
}

/** Reads a prompt typed as JSON into `{ sections }`, or `{ error }` when it can't be used. */
export function parsePromptJson(text) {
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch {
		return { error: 'Invalid JSON' };
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { error: 'The prompt must be a JSON object' };

	return { sections: sectionsOrNull(parsed) };
}
