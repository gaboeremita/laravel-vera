import { route } from 'ziggy-js';
import type { PortraitType, SavedEmotion, SavedPose } from '../types/assistants.ts';
import { serverApi } from './serverApi.ts';

/** An assistant's kind of portrait, with its emotions and standing poses. */
interface Expressions {
	portrait_type: PortraitType;
	hovers: boolean;
	shimmers: boolean;
	vrm_url: string | null;
	emotions: SavedEmotion[];
	poses: SavedPose[];
}

/** What an assistant's portrait has until their expressions load. */
export const NO_EXPRESSIONS: Expressions = { portrait_type: 'image', hovers: false, shimmers: false, vrm_url: null, emotions: [], poses: [] };

export const { useExpressionsQuery } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		expressions: build.query<Expressions, number>({
			query: (assistant) => ({ url: route('emotions.index', { assistant }), failure: 'Failed to load the expressions' }),
			providesTags: ['Assistant'],
		}),
	}),
});
