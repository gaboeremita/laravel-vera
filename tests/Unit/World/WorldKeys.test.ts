import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

Object.defineProperty(globalThis, 'HTMLElement', { value: class extends EventTarget {}, configurable: true });

const { KEY_PRIORITY, createKeyListeners, runKeyAction } = await import('../../../resources/js/components/world/navigation/worldKeys.ts');

let target: Window;
let heard: string[];

const press = (code: string, details: Partial<KeyboardEvent> = {}) => {
	const event = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false }, details) as KeyboardEvent;
	target.dispatchEvent(event);
	return event;
};
const hear = (name: string, takes: boolean) => () => {
	heard.push(name);
	return takes;
};

beforeEach(() => {
	target = new EventTarget() as Window;
	heard = [];
});

test('a key goes to the highest priority listener first and stops at the one that takes it', () => {
	const keys = createKeyListeners(target);
	keys.add(KEY_PRIORITY.page, hear('page', false));
	keys.add(KEY_PRIORITY.world, hear('world', true));
	keys.add(KEY_PRIORITY.panel, hear('panel', true));

	press('Escape');

	assert.deepEqual(heard, ['page', 'panel']);
});

test('the panel opened last hears a key before the ones under it', () => {
	const keys = createKeyListeners(target);
	keys.add(KEY_PRIORITY.panel, hear('inventory', true));
	const closeNarration = keys.add(KEY_PRIORITY.panel, hear('narration', true));

	press('Enter');
	closeNarration();
	press('Enter');

	assert.deepEqual(heard, ['narration', 'inventory']);
});

test('typing in a field and browser shortcuts are not world keys', () => {
	createKeyListeners(target).add(KEY_PRIORITY.world, hear('world', true));

	press('KeyK', { metaKey: true });
	press('KeyK', { ctrlKey: true });
	target = Object.assign(new HTMLElement(), { tagName: 'INPUT' }) as unknown as Window;
	createKeyListeners(target).add(KEY_PRIORITY.world, hear('world', true));
	press('KeyK');

	assert.deepEqual(heard, []);
});

test('an action runs once while its key is held down, and an arrow keeps running', () => {
	const runs: string[] = [];
	const actions = { map: () => { runs.push('map'); }, down: () => { runs.push('down'); } };
	createKeyListeners(target).add(KEY_PRIORITY.world, (event) => runKeyAction(event, actions));

	press('KeyM');
	press('KeyM', { repeat: true });
	press('ArrowDown');
	press('ArrowDown', { repeat: true });

	assert.deepEqual(runs, ['map', 'down', 'down']);
});

test('a key whose action is not available is left for the next listener and for the browser', () => {
	assert.equal(runKeyAction(press('Tab'), { inventory: null }), false);
	assert.equal(press('Tab').defaultPrevented, false);

	const event = press('Tab');
	assert.equal(runKeyAction(event, { inventory: () => {} }), true);
	assert.equal(event.defaultPrevented, true);
});
