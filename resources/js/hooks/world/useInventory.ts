import { useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import type { Inventory, InventoryItem, Narration } from '../../types/world.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { exchangesApi, useInventoryQuery } from '../../store/world/inventory.ts';
import type { SessionIds } from '../../store/world/sessions.ts';

interface InventoryOptions {
	sessionIds: SessionIds | null;
	onNarration: (title: string, body: Narration) => void;
}

interface PlayerInventory {
	inventory: Inventory | null;
	examineItem: (item: InventoryItem) => Promise<void>;
	tryItem: (item: InventoryItem, attempt: string | null) => Promise<void>;
	busyItemId: number | null;
}

/**
 * The player's inventory in a session, and what they do with an item: the
 * narration of examining or using it goes to `onNarration(title, body)`.
 */
export default function useInventory({ sessionIds, onNarration }: InventoryOptions): PlayerInventory {
	const dispatch = useAppDispatch();
	const { currentData: inventory = null } = useInventoryQuery(sessionIds ?? skipToken);
	const [busyItemId, setBusyItemId] = useState<number | null>(null);
	const { examineItem: examine, tryItem: use } = exchangesApi.endpoints;

	const examineItem = async (item: InventoryItem) => {
		if (!sessionIds) return;
		setBusyItemId(item.itemId);
		const { data } = await dispatch(examine.initiate({ ...sessionIds, item }, { track: false }));
		setBusyItemId(null);
		if (data) onNarration(`EXAMINING ${item.name.toUpperCase()}`, data);
	};
	const tryItem = async (item: InventoryItem, attempt: string | null) => {
		if (!sessionIds) return;
		setBusyItemId(item.itemId);
		const { data } = await dispatch(use.initiate({ ...sessionIds, item, attempt }, { track: false }));
		setBusyItemId(null);
		if (data) onNarration(`USING ${item.name.toUpperCase()}`, data);
	};

	return { inventory, examineItem, tryItem, busyItemId };
}
