import { useCallback } from 'react';
import { route } from 'ziggy-js';
import type { FactChoice, Item, StartingInventory } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import useServerData from '../useServerData.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

/** Who and what starts a session with something: residents by their id, and objects by their region's id and their own. */
export interface StartingInventories {
	player: StartingInventory;
	residents: Record<number, StartingInventory>;
	objects: Record<number, Record<string, StartingInventory>>;
}

/** An entry of the user's archives, as a picker shows it. */
export interface ArchiveEntryChoice {
	id: number;
	title: string;
	archiveName: string;
}

interface InventoryConfig {
	items: Item[];
	facts: FactChoice[];
	archiveEntries: ArchiveEntryChoice[];
	starting: StartingInventories;
}

type StartingInventoryRoute = 'worlds.starting-inventories.player.update' | 'worlds.starting-inventories.residents.update' | 'worlds.regions.objects.starting-inventory.update';

export interface WorldInventoryConfig extends InventoryConfig {
	reloadItems: () => Promise<unknown>;
	/** Saves a starting inventory, which `place` puts among the others. Throws the server's reason when it is refused. */
	saveStarting: (routeName: StartingInventoryRoute, parameters: Record<string, number | string>, draft: StartingInventory, place: (current: StartingInventories, saved: StartingInventory) => StartingInventories) => Promise<void>;
}

const EMPTY_CONFIG: InventoryConfig = { items: [], facts: [], archiveEntries: [], starting: { player: { credits: 0, items: [] }, residents: {}, objects: {} } };

const get = async <Body>(url: string) => readJson<Body>(await api.get(url));

async function loadArchiveEntries(): Promise<ArchiveEntryChoice[]> {
	const archives = await get<{ id: number }[]>(route('archives.index'));
	const detailed = await Promise.all(archives.map((archive) => get<{ name: string; entries: { id: number; title: string }[] }>(route('archives.show', { archive: archive.id }))));
	return detailed.flatMap((archive) => archive.entries.map((entry) => ({ id: entry.id, title: entry.title, archiveName: archive.name })));
}

/** A world's items, facts, starting inventories and the user's archive entries, for its configuration page. */
export default function useWorldInventoryConfig(worldId: number | string): WorldInventoryConfig {
	const dispatch = useAppDispatch();
	const load = useCallback(async () => {
		const [items, starting, facts, archiveEntries] = await Promise.all([
			get<Item[]>(route('worlds.items.index', { world: worldId })),
			get<StartingInventories>(route('worlds.starting-inventories.index', { world: worldId })),
			get<FactChoice[]>(route('worlds.facts.index', { world: worldId })),
			loadArchiveEntries(),
		]);
		// The server sends an empty collection as a list, and the editors look these up by id.
		return { items, facts, archiveEntries, starting: { player: starting.player, residents: { ...starting.residents }, objects: { ...starting.objects } } };
	}, [worldId]);
	const { data, setData, reload } = useServerData(load, { initial: EMPTY_CONFIG, failure: 'Failed to load items' });

	const saveStarting = useCallback<WorldInventoryConfig['saveStarting']>(async (routeName, parameters, draft, place) => {
		const saved = await readJson<StartingInventory>(await api.put(route(routeName, { world: worldId, ...parameters }), draft));
		setData((current) => ({ ...current, starting: place(current.starting, saved) }));
		dispatch(toastShown('Starting inventory saved', 'success'));
	}, [worldId, setData, dispatch]);

	return { ...data, reloadItems: reload, saveStarting };
}
