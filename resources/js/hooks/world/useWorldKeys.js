import { useEffect, useEffectEvent } from 'react';
import { KEY_PRIORITY, createKeyListeners, isPauseKey, runKeyAction } from '../../components/world/navigation/worldKeys.js';

const keyListeners = createKeyListeners(window);

function useKeyListener(listener, priority, enabled) {
	const hearKey = useEffectEvent(listener);

	useEffect(() => {
		if (!enabled) return undefined;
		return keyListeners.add(priority, (event) => hearKey(event));
	}, [priority, enabled]);
}

/** Runs `actions[name]` when the key WORLD_KEYS lists under that name is pressed, and leaves every other key alone. */
export function useKeyShortcuts(actions, { priority = KEY_PRIORITY.world, enabled = true } = {}) {
	useKeyListener((event) => runKeyAction(event, actions), priority, enabled);
}

/**
 * The keys of a panel that holds the keyboard while it is open: the ones it
 * doesn't use do nothing, except that the player can still pause. With
 * `onOtherKey` the panel takes those too.
 */
export function useModalKeys(actions, { priority = KEY_PRIORITY.panel, enabled = true, onOtherKey = null } = {}) {
	useKeyListener((event) => {
		if (runKeyAction(event, actions)) return true;
		if (!onOtherKey) return !isPauseKey(event);
		onOtherKey(event);
		return true;
	}, priority, enabled);
}
