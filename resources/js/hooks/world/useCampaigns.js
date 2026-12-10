import { useCallback } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';
import useServerData from '../useServerData.js';

/** A world's campaigns, for the campaign and quest editors. */
export default function useCampaigns(worldId, addToast) {
	const load = useCallback(async () => readJson(await api.get(route('worlds.campaigns.index', { world: worldId }))), [worldId]);
	const { data: campaigns, reload } = useServerData(load, { initial: [], failure: 'Failed to load campaigns', addToast });

	return { campaigns, reload };
}
