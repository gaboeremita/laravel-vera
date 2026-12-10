import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import useServerData from '../useServerData.js';

const EMPTY_CONFIG = { items: [], facts: [], archiveEntries: [], starting: { player: { credits: 0, items: [] }, residents: {}, objects: {} } };

const get = async (routeName, parameters) => readJson(await api.get(route(routeName, parameters)));

async function loadArchiveEntries() {
	const archives = await get('archives.index');
	const detailed = await Promise.all(archives.map((archive) => get('archives.show', { archive: archive.id })));
	return detailed.flatMap((archive) => archive.entries.map((entry) => ({ id: entry.id, title: entry.title, archiveName: archive.name })));
}

/** A world's items, facts, starting inventories and the user's archive entries, for its configuration page. */
export default function useWorldInventoryConfig(worldId, addToast) {
	const load = useCallback(async () => {
		const [items, starting, facts, archiveEntries] = await Promise.all([
			get('worlds.items.index', { world: worldId }),
			get('worlds.starting-inventories.index', { world: worldId }),
			get('worlds.facts.index', { world: worldId }),
			loadArchiveEntries(),
		]);
		// The server sends an empty collection as a list, and the editors look these up by id.
		return { items, facts, archiveEntries, starting: { player: starting.player, residents: { ...starting.residents }, objects: { ...starting.objects } } };
	}, [worldId]);
	const { data, setData, reload } = useServerData(load, { initial: EMPTY_CONFIG, failure: 'Failed to load items', addToast });

	/** Saves a starting inventory, which `place` puts among the others. Throws the server's reason when it is refused. */
	const saveStarting = useCallback(async (routeName, parameters, draft, place) => {
		const saved = await readJson(await api.put(route(routeName, { world: worldId, ...parameters }), draft));
		setData((current) => ({ ...current, starting: place(current.starting, saved) }));
		addToast('Starting inventory saved', 'success');
	}, [worldId, setData, addToast]);

	return { ...data, reloadItems: reload, saveStarting };
}
