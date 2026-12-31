import { useCallback, useEffect, useRef, useState } from 'react';
import { route } from 'ziggy-js';
import type { Inventory, InventoryItem, KnownFact, Narration } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import { inventoryChangeEntries, isReceivedMadeItem } from '../../components/world/inventory/inventoryChanges.ts';
import { playSound } from '../../utils/world/soundCache.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

interface ItemRouteParams {
	world: number | string;
	session: number | string;
	item: number;
}

interface InventoryOptions {
	worldId: number | string;
	sessionId: number | string | null;
	onNarration: (title: string, body: Narration) => void;
	onLearnedFacts: (learnedFacts: KnownFact[]) => void;
}

interface PlayerInventory {
	inventory: Inventory | null;
	applyInventory: (next: Inventory | null | undefined) => void;
	examineItem: (item: InventoryItem) => Promise<void>;
	tryItem: (item: InventoryItem, attempt: string | null) => Promise<void>;
	busyItemId: number | null;
	receivedMadeItem: InventoryItem | null;
	dismissReceivedMadeItem: () => void;
}

/**
 * The player's inventory in a session, and what they do with an item: the
 * narration of examining or using it goes to `onNarration(title, body)`. Any
 * response carrying `inventory` is passed to applyInventory, which toasts what
 * changed; items a resident made queue up in receivedMadeItems instead, to be
 * shown one at a time.
 */
export default function useInventory({ worldId, sessionId, onNarration, onLearnedFacts }: InventoryOptions): PlayerInventory {
	const dispatch = useAppDispatch();
	const [inventory, setInventory] = useState<Inventory | null>(null);
	const [receivedMadeItems, setReceivedMadeItems] = useState<InventoryItem[]>([]);
	const [busyItemId, setBusyItemId] = useState<number | null>(null);
	const inventoryRef = useRef<Inventory | null>(null);

	useEffect(() => {
		if (!worldId || !sessionId) return undefined;
		let cancelled = false;
		const load = async () => {
			try {
				const loaded = await readJson<Inventory>(await api.get(route('worlds.sessions.inventory.show', { world: worldId, session: sessionId })));
				if (cancelled) return;
				inventoryRef.current = loaded;
				setInventory(loaded);
			} catch {
				dispatch(toastShown('Failed to load your inventory', 'error'));
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [worldId, sessionId, dispatch]);

	const applyInventory = useCallback((next: Inventory | null | undefined) => {
		if (!next) return;
		const entries = inventoryChangeEntries(inventoryRef.current, next);
		const madeItems = entries.filter(isReceivedMadeItem).flatMap((entry) => entry.item ?? []);
		if (madeItems.length > 0) setReceivedMadeItems((current) => [...current, ...madeItems]);
		entries.forEach((entry) => {
			if (!isReceivedMadeItem(entry)) dispatch(toastShown(entry.text, 'info', { imageUrl: entry.imageUrl }));
			if (entry.delta > 0 && entry.sound) playSound(entry.sound).catch(() => dispatch(toastShown(`Couldn't play the sound for ${entry.text.replace(/^\+\d+ /, '')}`, 'error')));
		});
		inventoryRef.current = next;
		setInventory(next);
	}, [dispatch]);

	const dismissReceivedMadeItem = useCallback(() => setReceivedMadeItems((current) => current.slice(1)), []);

	const whileBusy = async (item: InventoryItem, act: (params: ItemRouteParams) => Promise<void>, failure: string) => {
		if (!sessionId) return;
		setBusyItemId(item.itemId);
		try {
			await act({ world: worldId, session: sessionId, item: item.itemId });
		} catch (error) {
			dispatch(toastShown(failureReason(error, failure), 'error'));
		} finally {
			setBusyItemId(null);
		}
	};
	const examineItem = (item: InventoryItem) => whileBusy(item, async (params) => {
		const body = await readJson<Narration & { learnedFacts: KnownFact[] }>(await api.get(route('worlds.sessions.items.examine', { ...params })));
		onNarration(`EXAMINING ${item.name.toUpperCase()}`, body);
		onLearnedFacts(body.learnedFacts);
	}, `Unable to examine ${item.name}`);
	const tryItem = (item: InventoryItem, attempt: string | null) => whileBusy(item, async (params) => {
		const body = await readJson<Narration & { inventory: Inventory }>(await api.post(route('worlds.sessions.items.use', { ...params }), { attempt }));
		applyInventory(body.inventory);
		onNarration(`USING ${item.name.toUpperCase()}`, body);
	}, `Unable to use ${item.name}`);

	return { inventory, applyInventory, examineItem, tryItem, busyItemId, receivedMadeItem: receivedMadeItems[0] ?? null, dismissReceivedMadeItem };
}
