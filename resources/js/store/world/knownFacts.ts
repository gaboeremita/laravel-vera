import { route } from 'ziggy-js';
import type { KnownFact } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';
import type { AppDispatch } from '../store.ts';
import { toastShown } from '../toasts.ts';
import { sessionParams } from './sessions.ts';
import type { SessionIds } from './sessions.ts';

export const knownFactsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** What the player has learned in a session, the newest first. */
		knownFacts: build.query<KnownFact[], SessionIds>({
			query: (ids) => ({ url: route('worlds.sessions.known-facts.index', sessionParams(ids)), failure: 'Failed to load what you have learned' }),
		}),
	}),
});

export const { useKnownFactsQuery } = knownFactsApi;

/** Shows what the player just learned, and tells them. */
export const factsLearned = (ids: SessionIds, learned: KnownFact[] | null | undefined) => (dispatch: AppDispatch): void => {
	if (!learned?.length) return;
	learned.forEach(({ topic }) => dispatch(toastShown(`You learned something: ${topic}`, 'info')));
	dispatch(knownFactsApi.util.updateQueryData('knownFacts', ids, (known) => [...learned, ...known.filter(({ factId }) => !learned.some((fact) => fact.factId === factId))]));
};

export const factForgotten = (ids: SessionIds, forgottenId: number) => (dispatch: AppDispatch): void => {
	dispatch(knownFactsApi.util.updateQueryData('knownFacts', ids, (known) => known.filter(({ factId }) => factId !== forgottenId)));
};
