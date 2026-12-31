import { useCallback } from 'react';
import { route } from 'ziggy-js';
import type { FactChoice } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import useServerData from '../useServerData.ts';
import type { AddToast } from '../useToast.ts';

/** Something a picker offers, by its id. */
interface Choice<Id = number> {
	id: Id;
	name: string;
}

export interface QuestOptions {
	regions: (Choice & { zones: Choice<string>[]; objects: (Choice<string> & { activities: Choice<string>[] })[] })[];
	residents: (Choice & { toolsUnsupported: boolean })[];
	sentiments: string[];
	items: Choice[];
	facts: FactChoice[];
	quests: { key: string; title: string; flags: string[]; tiers: string[] }[];
	campaigns: { key: string; title: string; tiers: string[] }[];
}

const EMPTY_OPTIONS: QuestOptions = { regions: [], residents: [], sentiments: [], items: [], facts: [], quests: [], campaigns: [] };

/**
 * Everything the quest editor's pickers choose from: the world's regions, residents, sentiments, items, facts, quests and campaigns.
 * A new worldVersion loads them again, for changes saved on the world itself.
 */
export default function useQuestOptions(worldId: number | string, addToast: AddToast, worldVersion = 0): { options: QuestOptions; reload: () => Promise<unknown> } {
	const load = useCallback(async () => readJson<QuestOptions>(await api.get(route('worlds.quest-options', { world: worldId }))), [worldId]);
	const { data: options, reload } = useServerData(load, { initial: EMPTY_OPTIONS, failure: 'Failed to load the quest editor\'s choices', addToast, version: worldVersion });

	return { options, reload };
}
