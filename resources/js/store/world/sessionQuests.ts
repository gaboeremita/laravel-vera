import { route } from 'ziggy-js';
import type { AnnouncedEnding, SessionCampaign, SessionQuestRun } from '../../types/quests.ts';
import { serverApi } from '../serverApi.ts';
import type { AppDispatch } from '../store.ts';
import { sessionParams } from './sessions.ts';
import type { SessionIds } from './sessions.ts';

interface SessionQuests {
	runs: SessionQuestRun[];
	campaigns: SessionCampaign[];
}

type RunOfSession = SessionIds & { runId: number };

const runParams = ({ runId, ...ids }: RunOfSession) => ({ ...sessionParams(ids), questRun: runId });

const questsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The quests and campaigns of a session. The server broadcasts every change after this. */
		sessionQuests: build.query<SessionQuests, SessionIds>({
			query: (ids) => ({ url: route('worlds.sessions.quests.index', sessionParams(ids)), failure: 'Failed to load your quests' }),
		}),
	}),
});

/** Shows runs as they are now, in place of any copy of them. */
export const questRunsChanged = (ids: SessionIds, changed: SessionQuestRun[]) => (dispatch: AppDispatch): void => {
	dispatch(questsApi.util.updateQueryData('sessionQuests', ids, (quests) => {
		const added = changed.filter(({ id }) => !quests.runs.some((run) => run.id === id));
		quests.runs = [...quests.runs.map((run) => changed.find(({ id }) => id === run.id) ?? run), ...added];
	}));
};

/** Shows how the ending of a run or a campaign goes. */
export const endingAnnounced = (ids: SessionIds, { runId, campaignId, ending, endingStatus }: Omit<AnnouncedEnding, 'title'>) => (dispatch: AppDispatch): void => {
	dispatch(questsApi.util.updateQueryData('sessionQuests', ids, ({ runs, campaigns }) => {
		const run = runs.find(({ id }) => id === runId);
		if (run && run.status !== 'available') Object.assign(run, { ending, endingStatus });
		const campaign = campaigns.find(({ id }) => id === campaignId);
		if (campaign) Object.assign(campaign, { ending, endingStatus });
	}));
};

export const questRunsApi = questsApi.injectEndpoints({
	endpoints: (build) => ({
		/** Queues the ending of a run to be written again after it failed. */
		writeEndingAgain: build.mutation<unknown, RunOfSession>({
			query: (run) => ({ url: route('worlds.sessions.quest-runs.assess', runParams(run)), method: 'POST', body: {}, failure: 'Unable to write the ending again' }),
			onQueryStarted: async ({ runId, ...ids }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(() => dispatch(questsApi.util.updateQueryData('sessionQuests', ids, ({ runs }) => {
					const run = runs.find(({ id }) => id === runId);
					if (run && run.status !== 'available') run.endingStatus = 'pending';
				})), () => undefined);
			},
		}),
		abandonQuest: build.mutation<SessionQuestRun, RunOfSession>({
			query: (run) => ({ url: route('worlds.sessions.quest-runs.abandon', runParams(run)), method: 'POST', body: {}, failure: 'Unable to abandon the quest' }),
			onQueryStarted: async ({ runId, ...ids }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(questRunsChanged(ids, [data])), () => undefined);
			},
		}),
		answerQuestOffer: build.mutation<{ line: string; run: SessionQuestRun }, SessionIds & { offerId: number; accept: boolean }>({
			query: ({ offerId, accept, ...ids }) => ({ url: route('worlds.sessions.quest-offers.answer', { ...sessionParams(ids), offer: offerId }), method: 'POST', body: { accept }, failure: 'Unable to send your answer' }),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(questRunsChanged({ worldId, sessionId }, [data.run])), () => undefined);
			},
		}),
		/** Withdraws the quests offered in a conversation that got no answer. */
		withdrawQuestOffers: build.mutation<unknown, SessionIds & { conversationId: number }>({
			query: ({ conversationId, ...ids }) => ({ url: route('worlds.sessions.conversations.quest-offers.withdraw', { ...sessionParams(ids), conversation: conversationId }), method: 'POST', failure: () => 'Unable to withdraw the unanswered offer' }),
		}),
	}),
});

export const { useSessionQuestsQuery } = questsApi;
export const { useWriteEndingAgainMutation, useAbandonQuestMutation, useAnswerQuestOfferMutation } = questRunsApi;
