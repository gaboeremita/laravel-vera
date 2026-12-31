import { route } from 'ziggy-js';
import type { Campaign, Quest } from '../../types/quests.ts';
import type { FactChoice } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';
import { FACT_LIST } from './facts.ts';

/** Something a picker offers, by its id. */
interface Choice<Id = number> {
	id: Id;
	name: string;
}

/** Everything the quest editor's pickers choose from. */
export interface QuestOptions {
	regions: (Choice & { zones: Choice<string>[]; objects: (Choice<string> & { activities: Choice<string>[] })[] })[];
	residents: (Choice & { toolsUnsupported: boolean })[];
	sentiments: string[];
	items: Choice[];
	facts: FactChoice[];
	quests: { key: string; title: string; flags: string[]; tiers: string[] }[];
	campaigns: { key: string; title: string; tiers: string[] }[];
}

/** A quest as the server saves it. The server checks the definition, which can come from JSON the user wrote. */
interface QuestPayload extends Pick<Quest, 'key' | 'title' | 'campaignId'> {
	definition: unknown;
}

interface SavedQuest {
	quest: Quest;
	warnings?: string[];
}

/** The choices until they load. */
export const NO_QUEST_OPTIONS: QuestOptions = { regions: [], residents: [], sentiments: [], items: [], facts: [], quests: [], campaigns: [] };

/** A quest names things of its world, and the server checks that they are still there. */
const QUEST_AND_ITS_WORLD = ['Quest', 'World', 'Resident', 'Item', FACT_LIST] as const;

/** Campaigns share the tag of quests, because saving either one changes which quests are in which campaign. */
export const {
	useQuestsQuery,
	useCampaignsQuery,
	useQuestOptionsQuery,
	useSaveQuestMutation,
	useDeleteQuestMutation,
	useSaveCampaignMutation,
	useDeleteCampaignMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		quests: build.query<Quest[], number>({
			query: (world) => ({ url: route('worlds.quests.index', { world }), failure: 'Failed to load quests' }),
			providesTags: QUEST_AND_ITS_WORLD,
		}),
		campaigns: build.query<Campaign[], number>({
			query: (world) => ({ url: route('worlds.campaigns.index', { world }), failure: 'Failed to load campaigns' }),
			providesTags: ['Quest'],
		}),
		questOptions: build.query<QuestOptions, number>({
			query: (world) => ({ url: route('worlds.quest-options', { world }), failure: 'Failed to load the quest editor\'s choices' }),
			providesTags: QUEST_AND_ITS_WORLD,
		}),
		/** A quest without an id is created. */
		saveQuest: build.mutation<SavedQuest, { worldId: number; questId: number | null; payload: QuestPayload }>({
			query: ({ worldId, questId, payload }) => ({
				...(questId === null
					? { url: route('worlds.quests.store', { world: worldId }), method: 'POST' }
					: { url: route('worlds.quests.update', { world: worldId, quest: questId }), method: 'PATCH' }),
				body: payload,
				success: ({ quest }: SavedQuest) => `${quest.title} saved`,
				failure: ({ errors, message }) => (errors ? 'The quest has problems; they are shown on the fields.' : message || 'Failed to save the quest'),
			}),
			invalidatesTags: ['Quest'],
		}),
		deleteQuest: build.mutation<unknown, { worldId: number; quest: Pick<Quest, 'id' | 'title'> }>({
			query: ({ worldId, quest }) => ({ url: route('worlds.quests.destroy', { world: worldId, quest: quest.id }), method: 'DELETE', success: `${quest.title} deleted`, failure: 'Failed to delete the quest' }),
			invalidatesTags: ['Quest'],
		}),
		/** A campaign without an id is created. */
		saveCampaign: build.mutation<Campaign, { worldId: number; campaignId: number | null; payload: Omit<Campaign, 'id'> }>({
			query: ({ worldId, campaignId, payload }) => ({
				...(campaignId === null
					? { url: route('worlds.campaigns.store', { world: worldId }), method: 'POST' }
					: { url: route('worlds.campaigns.update', { world: worldId, campaign: campaignId }), method: 'PATCH' }),
				body: payload,
				success: ({ title }: Campaign) => `${title} saved`,
				failure: 'Failed to save the campaign',
			}),
			invalidatesTags: ['Quest'],
		}),
		deleteCampaign: build.mutation<unknown, { worldId: number; campaign: Pick<Campaign, 'id' | 'title'> }>({
			query: ({ worldId, campaign }) => ({ url: route('worlds.campaigns.destroy', { world: worldId, campaign: campaign.id }), method: 'DELETE', success: `${campaign.title} deleted`, failure: 'Failed to delete the campaign' }),
			invalidatesTags: ['Quest'],
		}),
	}),
});
