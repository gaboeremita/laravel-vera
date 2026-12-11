import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import { inventoryChangeEntries, isReceivedMadeItem } from '../../components/world/inventory/inventoryChanges.js';
import { playSound } from '../../utils/world/soundCache.js';

/**
 * The player's inventory in a session, and what they do with an item: the
 * narration of examining or using it goes to `onNarration(title, body)`. Any
 * response carrying `inventory` is passed to applyInventory, which toasts what
 * changed; items a resident made queue up in receivedMadeItems instead, to be
 * shown one at a time.
 */
export default function useInventory({ worldId, sessionId, addToast, onNarration, onLearnedFacts }) {
	const [inventory, setInventory] = useState(null);
	const [receivedMadeItems, setReceivedMadeItems] = useState([]);
	const [busyItemId, setBusyItemId] = useState(null);
	const inventoryRef = useRef(null);

	useEffect(() => {
		if (!worldId || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const loaded = await readJson(await api.get(route('worlds.sessions.inventory.show', { world: worldId, session: sessionId })));
				if (cancelled) return;
				inventoryRef.current = loaded;
				setInventory(loaded);
			} catch {
				addToast('Failed to load your inventory', 'error');
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [worldId, sessionId, addToast]);

	const applyInventory = useCallback((next) => {
		if (!next) return;
		const entries = inventoryChangeEntries(inventoryRef.current, next);
		const madeItems = entries.filter(isReceivedMadeItem).map((entry) => entry.item);
		if (madeItems.length > 0) setReceivedMadeItems((current) => [...current, ...madeItems]);
		entries.forEach((entry) => {
			if (!isReceivedMadeItem(entry)) addToast(entry.text, 'info', { imageUrl: entry.imageUrl });
			if (entry.delta > 0 && entry.sound) playSound(entry.sound).catch(() => addToast(`Couldn't play the sound for ${entry.text.replace(/^\+\d+ /, '')}`, 'error'));
		});
		inventoryRef.current = next;
		setInventory(next);
	}, [addToast]);

	const dismissReceivedMadeItem = useCallback(() => setReceivedMadeItems((current) => current.slice(1)), []);

	const whileBusy = async (item, act, failure) => {
		setBusyItemId(item.itemId);
		try {
			await act({ world: worldId, session: sessionId, item: item.itemId });
		} catch (error) {
			addToast(error.message || failure, 'error');
		} finally {
			setBusyItemId(null);
		}
	};
	const examineItem = (item) => whileBusy(item, async (params) => {
		const body = await readJson(await api.get(route('worlds.sessions.items.examine', params)));
		onNarration(`EXAMINING ${item.name.toUpperCase()}`, body);
		onLearnedFacts(body.learnedFacts);
	}, `Unable to examine ${item.name}`);
	const tryItem = (item, attempt) => whileBusy(item, async (params) => {
		const body = await readJson(await api.post(route('worlds.sessions.items.use', params), { attempt }));
		applyInventory(body.inventory);
		onNarration(`USING ${item.name.toUpperCase()}`, body);
	}, `Unable to use ${item.name}`);

	return { inventory, applyInventory, examineItem, tryItem, busyItemId, receivedMadeItem: receivedMadeItems[0] ?? null, dismissReceivedMadeItem };
}
