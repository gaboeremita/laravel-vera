import { route } from 'ziggy-js';
import type { World } from '../../types/world.ts';
import { api, ensureOk, readJson } from '../../utils/api.ts';
import { reportChange } from '../../utils/reportChange.ts';
import useServerData from '../useServerData.ts';
import type { AddToast } from '../useToast.ts';

interface Worlds {
	worlds: World[];
	isLoading: boolean;
	deleteWorld: (id: number) => Promise<unknown>;
}

const loadWorlds = async () => readJson<World[]>(await api.get(route('worlds.index')));

export default function useWorlds(addToast: AddToast): Worlds {
	const { data: worlds, setData: setWorlds, isLoading } = useServerData(loadWorlds, { initial: [], failure: 'Failed to load worlds', addToast });

	const deleteWorld = (id: number) => reportChange(addToast, { failure: 'Failed to delete world' }, async () => {
		await ensureOk(await api.delete(route('worlds.destroy', { world: id })));
		setWorlds((current) => current.filter((world) => world.id !== id));
	});

	return { worlds, isLoading, deleteWorld };
}
