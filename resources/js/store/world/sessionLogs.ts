import { route } from 'ziggy-js';
import { serverApi } from '../serverApi.ts';
import { sessionParams } from './sessions.ts';
import type { SessionIds } from './sessions.ts';

/** What was recorded with an event. Each kind has details of its own besides the ones named here. */
export interface QuestEventPayload {
	[detail: string]: unknown;
	because?: string | null;
	lookups?: { part: string; value: string | number; asks: string }[];
	offerWhenHeld?: boolean;
	unmetParts?: string[];
	met?: boolean;
}

export interface QuestEvent {
	id: number;
	questTitle: string;
	run: number;
	beat: string | null;
	type: string;
	payload: QuestEventPayload | null;
	byCreator: boolean;
	createdAt: string;
}

/** A time somebody tried to make a fact known, and what the review said of it. */
export interface RevealAttempt {
	id: number;
	factTopic: string;
	holderName: string;
	source: string;
	reason: string | null;
	reviewed: boolean;
	approved: boolean;
	verdict: string | null;
	createdAt: string;
}

export const { useQuestEventsQuery, useRevealAttemptsQuery } = serverApi.injectEndpoints({
	endpoints: (build) => ({
		questEvents: build.query<QuestEvent[], SessionIds>({
			query: (ids) => ({ url: route('worlds.sessions.quest-events.index', sessionParams(ids)), failure: 'Failed to load the quest log' }),
		}),
		revealAttempts: build.query<RevealAttempt[], SessionIds>({
			query: (ids) => ({ url: route('worlds.sessions.reveal-attempts.index', sessionParams(ids)), failure: 'Failed to load the reveal log' }),
		}),
	}),
});
