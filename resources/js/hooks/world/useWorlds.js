import { route } from 'ziggy-js';
import { api, ensureOk, readJson } from '../../utils/api.js';
import { reportChange } from '../../utils/reportChange.js';
import useServerData from '../useServerData.js';

const loadWorlds = async () => readJson(await api.get(route('worlds.index')));

export default function useWorlds(addToast) {
	const { data: worlds, setData: setWorlds, isLoading } = useServerData(loadWorlds, { initial: [], failure: 'Failed to load worlds', addToast });

	const deleteWorld = (id) => reportChange(addToast, { failure: 'Failed to delete world' }, async () => {
		await ensureOk(await api.delete(route('worlds.destroy', { world: id })));
		setWorlds((current) => current.filter((world) => world.id !== id));
	});

	return { worlds, isLoading, deleteWorld };
}
