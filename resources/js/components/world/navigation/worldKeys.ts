import { isTypingTarget } from './keyboardFocus.ts';

/** The keys of a world, by what they do. The player's own movement keys are held down, and live in FirstPersonController. */
export const WORLD_KEYS = {
	confirm: ['Enter', 'NumpadEnter'],
	close: ['Escape'],
	up: ['ArrowUp'],
	down: ['ArrowDown'],
	left: ['ArrowLeft'],
	right: ['ArrowRight'],
	pause: ['KeyP'],
	creator: ['KeyT'],
	creatorTabs: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'],
	inventory: ['Tab'],
	examine: ['KeyX'],
	learnedFacts: ['KeyJ'],
	questLog: ['KeyK'],
	map: ['KeyM'],
	performance: ['KeyI'],
	voice: ['KeyO'],
	muteMusic: ['KeyN'],
	inspect: ['KeyE'],
	aboutPlace: ['KeyG'],
	chat: ['KeyC'],
	speak: ['KeyV'],
	dictate: ['KeyB'],
	follow: ['KeyF'],
	stop: ['KeyX'],
	listenIn: ['KeyL'],
};

const REPEATING_ACTIONS = ['up', 'down', 'left', 'right'];

/** Who hears a key first: pause and the Creator menu, then open panels, then the inspect card, then the world itself. */
export const KEY_PRIORITY = { page: 0, panel: 1, card: 2, world: 3 };

export type WorldKey = keyof typeof WORLD_KEYS;

/** What each key does. One whose action is null or missing is left to the next listener. */
export type KeyActions = Partial<Record<WorldKey, ((event: KeyboardEvent) => void) | null | false>>;

/** Hears a key press, and returns whether it did something with it. */
export type KeyListener = (event: KeyboardEvent) => boolean;

export interface KeyListeners {
	add: (priority: number, listener: KeyListener) => () => void;
}

export function isPauseKey(event: KeyboardEvent): boolean {
	return WORLD_KEYS.pause.includes(event.code);
}

/**
 * Runs the action the pressed key belongs to, and returns whether there was
 * one. An action that is null right now leaves its key to the next listener.
 * Holding a key down runs its action once, except for the arrows.
 */
export function runKeyAction(event: KeyboardEvent, actions: KeyActions): boolean {
	const name = (Object.keys(actions) as WorldKey[]).find((candidate) => actions[candidate] && WORLD_KEYS[candidate].includes(event.code));
	const action = name && actions[name];
	if (!action) return false;
	event.preventDefault();
	if (!event.repeat || REPEATING_ACTIONS.includes(name)) action(event);
	return true;
}

/**
 * The key listeners of a world, asked in order of priority and newest first
 * until one returns true, so a key press does one thing. Typing in a field
 * and browser shortcuts never reach them.
 */
export function createKeyListeners(target: Window): KeyListeners {
	let entries: { priority: number; listener: KeyListener }[] = [];

	const keyDown = (event: KeyboardEvent) => {
		if (isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
		entries.some((entry) => entry.listener(event));
	};

	const add = (priority: number, listener: KeyListener) => {
		const entry = { priority, listener };
		if (entries.length === 0) target.addEventListener('keydown', keyDown, true);
		entries = [entry, ...entries].sort((a, b) => a.priority - b.priority);
		return () => {
			entries = entries.filter((existing) => existing !== entry);
			if (entries.length === 0) target.removeEventListener('keydown', keyDown, true);
		};
	};

	return { add };
}
