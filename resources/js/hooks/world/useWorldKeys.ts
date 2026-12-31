import { useEffect, useEffectEvent } from 'react';
import { KEY_PRIORITY, createKeyListeners, isPauseKey, runKeyAction } from '../../components/world/navigation/worldKeys.ts';
import type { KeyActions, KeyListener } from '../../components/world/navigation/worldKeys.ts';

interface KeyOptions {
	priority?: number;
	enabled?: boolean;
}

interface ModalKeyOptions extends KeyOptions {
	onOtherKey?: ((event: KeyboardEvent) => void) | null;
}

const keyListeners = createKeyListeners(window);

function useKeyListener(listener: KeyListener, priority: number, enabled: boolean): void {
	const hearKey = useEffectEvent(listener);

	useEffect(() => {
		if (!enabled) return undefined;
		return keyListeners.add(priority, (event) => hearKey(event));
	}, [priority, enabled]);
}

/** Runs `actions[name]` when the key WORLD_KEYS lists under that name is pressed, and leaves every other key alone. */
export function useKeyShortcuts(actions: KeyActions, { priority = KEY_PRIORITY.world, enabled = true }: KeyOptions = {}): void {
	useKeyListener((event) => runKeyAction(event, actions), priority, enabled);
}

/**
 * The keys of a panel that holds the keyboard while it is open: the ones it
 * doesn't use do nothing, except that the player can still pause. With
 * `onOtherKey` the panel takes those too.
 */
export function useModalKeys(actions: KeyActions, { priority = KEY_PRIORITY.panel, enabled = true, onOtherKey = null }: ModalKeyOptions = {}): void {
	useKeyListener((event) => {
		if (runKeyAction(event, actions)) return true;
		if (!onOtherKey) return !isPauseKey(event);
		onOtherKey(event);
		return true;
	}, priority, enabled);
}
