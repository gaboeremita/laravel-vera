import { route } from 'ziggy-js';
import type { BodyPlacement, Point, WorldSession } from '../../types/world.ts';
import { serverApi } from '../serverApi.ts';

/** One session of a world. */
export interface SessionIds {
	worldId: number;
	sessionId: number;
}

export interface ResidentOfSession extends SessionIds {
	residentId: number;
}

/** Where the player comes into a region, and what they face. */
export interface RegionArrival {
	regionId: number;
	position: Point;
	facing: number;
}

/** Where the server put the player. `landInZone` is a zone it leaves to the player's side to find a standing place in. */
export interface TravelArrival extends RegionArrival {
	landInZone?: string | null;
}

export const sessionParams = ({ worldId, sessionId }: SessionIds): { world: number; session: number } => ({ world: worldId, session: sessionId });

export const residentParams = ({ residentId, ...ids }: ResidentOfSession): { world: number; session: number; resident: number } => ({ ...sessionParams(ids), resident: residentId });

export const sessionsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** The session as it's saved, or null when the world has none with this id. */
		session: build.query<WorldSession | null, SessionIds>({
			query: ({ worldId }) => ({ url: route('worlds.sessions.index', { world: worldId }), failure: 'Failed to load the session' }),
			transformResponse: (sessions: WorldSession[], _meta, { sessionId }) => sessions.find((session) => session.id === sessionId) ?? null,
		}),
		travelThroughPassage: build.mutation<TravelArrival, SessionIds & { regionId: number; passageId: string; followerIds: number[] }>({
			query: ({ worldId, sessionId, ...journey }) => ({ url: route('worlds.sessions.travel', sessionParams({ worldId, sessionId })), method: 'POST', body: journey, failure: 'Unable to go there' }),
		}),
		savePlayerPosition: build.mutation<unknown, SessionIds & { regionId: number; position: Point }>({
			query: ({ regionId, position, ...ids }) => ({ url: route('worlds.sessions.position.update', sessionParams(ids)), method: 'PUT', body: { regionId, position } }),
		}),
		saveResidentState: build.mutation<unknown, ResidentOfSession & { regionId: number; state: BodyPlacement }>({
			query: ({ regionId, state, ...ids }) => ({ url: route('worlds.sessions.residents.state.update', residentParams(ids)), method: 'PUT', body: { regionId, ...state } }),
		}),
	}),
});

export const { useTravelThroughPassageMutation } = sessionsApi;
