import { route } from 'ziggy-js';
import type { ConversationTranscript } from '../../types/chat.ts';
import type { ResidentExpression } from '../../types/world.ts';
import { withReason } from '../requestServer.ts';
import { serverApi } from '../serverApi.ts';
import { residentParams, sessionParams } from './sessions.ts';
import type { ResidentOfSession, SessionIds } from './sessions.ts';
import { shimmeringChanged } from './visits.ts';

export interface ConversationLine {
	id: number | string;
	residentId: number | null;
	content: string;
}

/** The next line of a conversation, and whether another one follows. */
interface ConversationTurn {
	status: 'active' | 'paused';
	message: (ConversationLine & { pose: string | null }) | null;
	shimmeringResidentIds: number[];
	fakeShimmeringResidentIds: number[];
}

/** A conversation two residents have with each other. */
interface ConversationOfSession extends SessionIds {
	conversationId: number;
}

/** Something a resident sees or says. `what` says what didn't work when it can't be stored. */
interface Observation extends ResidentOfSession {
	line: string;
	expression?: ResidentExpression | null;
	what: string;
}

interface ConversationStart extends ResidentOfSession {
	residentName: string;
	otherId: number;
	line: string;
	expression: ResidentExpression | null;
}

interface NextLine extends ConversationOfSession {
	names: string[];
	moment: object;
}

const conversationParams = ({ conversationId, ...ids }: ConversationOfSession) => ({ ...sessionParams(ids), residentConversation: conversationId });

export const residentConversationsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The id of the player's conversation with a resident in this session, which the server starts when there is none. */
		playerConversationId: build.query<number, ResidentOfSession>({
			query: (resident) => ({ url: route('worlds.sessions.residents.chat.store', residentParams(resident)), method: 'POST', failure: 'Unable to start a conversation' }),
			transformResponse: ({ id }: { id: number }) => id,
			// The Creator menu can switch the session to another conversation.
			keepUnusedDataFor: 0,
		}),
		/** Stores a line in what a resident remembers of the player. */
		addObservation: build.mutation<unknown, Observation>({
			query: ({ line, expression, what, ...resident }) => ({ url: route('worlds.sessions.residents.observations.store', residentParams(resident)), method: 'POST', body: { line, expression }, failure: withReason(what) }),
		}),
		/** Has two residents start talking. It's refused with a 409 while the other one is talking with somebody else. */
		startResidentConversation: build.mutation<{ conversationId: number }, ConversationStart>({
			query: ({ residentName, otherId, line, expression, ...resident }) => ({
				url: route('worlds.sessions.residents.conversations.store', residentParams(resident)),
				method: 'POST',
				body: { with: otherId, line, expression },
				failure: (error) => (error.status === 409 ? null : withReason(`${residentName} couldn't start talking`)(error)),
			}),
		}),
		/** Has the next resident say their line. It's refused with a 429 while the last one was a moment ago. */
		sayNextLine: build.mutation<ConversationTurn, NextLine>({
			query: ({ names, moment, ...conversation }) => ({
				url: route('worlds.sessions.conversations.turns.store', conversationParams(conversation)),
				method: 'POST',
				body: moment,
				failure: ({ status, message }) => (status === 429 ? null : `${names.join(' and ')} stopped talking: ${message || `HTTP ${status}`}`),
			}),
			onQueryStarted: async ({ worldId, sessionId }, { dispatch, queryFulfilled }) => {
				await queryFulfilled.then(({ data }) => dispatch(shimmeringChanged({ worldId, sessionId }, data.shimmeringResidentIds, data.fakeShimmeringResidentIds)), () => undefined);
			},
		}),
		pauseConversation: build.mutation<unknown, ConversationOfSession>({
			query: (conversation) => ({ url: route('worlds.sessions.conversations.pause', conversationParams(conversation)), method: 'POST' }),
		}),
		/** What two residents have said to each other. Reading it makes the player somebody who listens in. */
		overheardConversation: build.query<ConversationTranscript, ConversationOfSession>({
			queryFn: async (conversation, _api, _options, request) => {
				const joined = await request({ url: route('worlds.sessions.conversations.observers.store', conversationParams(conversation)), method: 'POST' });
				if (joined.error) return { error: joined.error };
				const { data, error } = await request(route('worlds.sessions.conversations.show', conversationParams(conversation)));
				return error ? { error } : { data: (data as { data: ConversationTranscript }).data };
			},
			keepUnusedDataFor: 0,
		}),
	}),
});

export const { usePlayerConversationIdQuery, useOverheardConversationQuery } = residentConversationsApi;
