import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import useServerData from '../useServerData.js';

const EMPTY_OPTIONS = { regions: [], residents: [], sentiments: [], items: [], facts: [], quests: [], campaigns: [] };

/**
 * Everything the quest editor's pickers choose from: the world's regions, residents, sentiments, items, facts, quests and campaigns.
 * A new worldVersion loads them again, for changes saved on the world itself.
 */
export default function useQuestOptions(worldId, addToast, worldVersion = 0) {
	const load = useCallback(async () => readJson(await api.get(route('worlds.quest-options', { world: worldId }))), [worldId]);
	const { data: options, reload } = useServerData(load, { initial: EMPTY_OPTIONS, failure: 'Failed to load the quest editor\'s choices', addToast, version: worldVersion });

	return { options, reload };
}
