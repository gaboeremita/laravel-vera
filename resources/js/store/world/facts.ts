import { route } from 'ziggy-js';
import type { Fact, FactChoice } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';

/** A resident's facts. `toolsUnsupported` says why their model can't share them, when it can't. */
export interface ResidentFacts {
	facts: Fact[];
	toolsUnsupported: string | null;
}

/** A fact as the user writes it. */
export type FactDraft = Omit<Fact, 'id' | 'usage'>;

interface FactsOfResident {
	worldId: number;
	residentId: number;
}

/** What every fact of a world is listed under. The facts of one resident have their id. */
export const FACT_LIST = { type: 'Fact', id: 'list' } as const;

export const {
	useWorldFactsQuery,
	useResidentFactsQuery,
	useLazyResidentFactsQuery,
	useSaveFactMutation,
	useDeleteFactMutation,
} = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** Every fact of a world, for a picker. */
		worldFacts: build.query<FactChoice[], number>({
			query: (world) => ({ url: route('worlds.facts.index', { world }), failure: 'Failed to load facts' }),
			providesTags: [FACT_LIST],
		}),
		residentFacts: build.query<ResidentFacts, FactsOfResident>({
			query: ({ worldId, residentId }) => ({ url: route('worlds.residents.facts.index', { world: worldId, resident: residentId }), failure: 'Failed to load facts' }),
			providesTags: (_facts, _error, { residentId }) => [{ type: 'Fact', id: residentId }],
		}),
		/** A fact without an id is created. Its form shows why one is refused. */
		saveFact: build.mutation<Fact, FactsOfResident & { factId: number | null; draft: FactDraft }>({
			query: ({ worldId, residentId, factId, draft }) => ({
				...(factId === null
					? { url: route('worlds.residents.facts.store', { world: worldId, resident: residentId }), method: 'POST' }
					: { url: route('worlds.residents.facts.update', { world: worldId, resident: residentId, fact: factId }), method: 'PATCH' }),
				body: draft,
			}),
			invalidatesTags: (_fact, _error, { residentId }) => [{ type: 'Fact', id: residentId }, FACT_LIST],
		}),
		/** An item that revealed the fact reveals nothing afterwards. */
		deleteFact: build.mutation<unknown, FactsOfResident & { factId: number }>({
			query: ({ worldId, residentId, factId }) => ({ url: route('worlds.residents.facts.destroy', { world: worldId, resident: residentId, fact: factId }), method: 'DELETE', failure: 'Unable to delete the fact' }),
			invalidatesTags: (_answer, _error, { residentId }) => [{ type: 'Fact', id: residentId }, FACT_LIST, 'Item'],
		}),
	}),
});
