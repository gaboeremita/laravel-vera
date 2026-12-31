/**
 * Edits to a prompt: an object of named sections, where each value is a text, a
 * list of texts or another object. `path` is the keys that lead to a value, such
 * as ['appearance', 'general']. Every edit returns a new tree.
 */

export type PromptValue = string | string[] | PromptSections;

export interface PromptSections {
	[key: string]: PromptValue;
}

export type PromptPath = string[];

export type PromptValueType = 'string' | 'list' | 'object';

type ParsedPrompt = { sections: PromptSections | null; error?: undefined } | { sections?: undefined; error: string };

const EMPTY_VALUES: Record<PromptValueType, PromptValue> = { string: '', list: [''], object: {} };

/** The value a path leads to, which the caller knows to be sections or a list. */
function nodeAt<Node extends PromptValue>(tree: PromptSections, path: PromptPath): Node {
	return path.reduce<PromptValue | undefined>((node, key) => (node as PromptSections)[key], tree) as Node;
}

function edit<Node extends PromptValue>(tree: PromptSections | null, path: PromptPath, change: (node: Node) => void): PromptSections {
	const updated = structuredClone(tree ?? {});
	change(nodeAt<Node>(updated, path));
	return updated;
}

function splitPath(path: PromptPath) {
	return { parentPath: path.slice(0, -1), key: path.at(-1) as string };
}

export function setValue(tree: PromptSections | null, path: PromptPath, value: PromptValue): PromptSections {
	const { parentPath, key } = splitPath(path);
	return edit<PromptSections>(tree, parentPath, (parent) => { parent[key] = value; });
}

/** Adds an empty value. A key that is already taken keeps its value. */
export function addKey(tree: PromptSections | null, parentPath: PromptPath, key: string, type: PromptValueType): PromptSections {
	return edit<PromptSections>(tree, parentPath, (parent) => {
		if (!Object.hasOwn(parent, key)) parent[key] = structuredClone(EMPTY_VALUES[type]);
	});
}

export function removeKey(tree: PromptSections | null, path: PromptPath): PromptSections {
	const { parentPath, key } = splitPath(path);
	return edit<PromptSections>(tree, parentPath, (parent) => { delete parent[key]; });
}

/** Renames a key in place, so the order stays the same. A name that is already taken changes nothing. */
export function renameKey(tree: PromptSections, path: PromptPath, newKey: string): PromptSections {
	const { parentPath, key } = splitPath(path);
	const parent = nodeAt<PromptSections>(tree, parentPath);
	if (Object.hasOwn(parent, newKey)) return tree;

	const renamed = Object.fromEntries(Object.entries(parent).map(([name, value]) => [name === key ? newKey : name, value]));

	return parentPath.length === 0 ? renamed : setValue(tree, parentPath, renamed);
}

export function addListItem(tree: PromptSections | null, path: PromptPath): PromptSections {
	return edit<string[]>(tree, path, (list) => { list.push(''); });
}

export function removeListItem(tree: PromptSections | null, path: PromptPath, index: number): PromptSections {
	return edit<string[]>(tree, path, (list) => { list.splice(index, 1); });
}

export function updateListItem(tree: PromptSections | null, path: PromptPath, index: number, value: string): PromptSections {
	return edit<string[]>(tree, path, (list) => { list[index] = value; });
}

/** A prompt without sections is stored as null. */
export function sectionsOrNull(tree: PromptSections | null): PromptSections | null {
	return tree && Object.keys(tree).length > 0 ? tree : null;
}

/** Reads a prompt typed as JSON into `{ sections }`, or `{ error }` when it can't be used. */
export function parsePromptJson(text: string): ParsedPrompt {
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return { error: 'Invalid JSON' };
	}
	if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { error: 'The prompt must be a JSON object' };

	return { sections: sectionsOrNull(parsed as PromptSections) };
}
