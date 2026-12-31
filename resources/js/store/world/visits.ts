import { route } from 'ziggy-js';
import type { ResidentState, SessionObjectState, WorldSession } from '../../types/world.ts';
import type { ServerError } from '../requestServer.ts';
import { serverApi } from '../serverApi.ts';
import type { AppDispatch, RootState } from '../store.ts';
import { toastShown } from '../toasts.ts';
import { regionsApi } from './regions.ts';
import { sessionParams, sessionsApi } from './sessions.ts';
import type { RegionArrival, SessionIds } from './sessions.ts';
import { worldsApi } from './worlds.ts';

/** The world the player opens, in one of its sessions or only to look around. */
export interface VisitedWorld {
	worldId: number;
	sessionId: number | null;
}

/** Where the player is in a world. `enteredAt` is new every time they come into a region, even the one they were in. */
interface WorldVisit {
	regionId: number;
	arrivalFacing: number | null;
	enteredAt: number;
	session: WorldSession | null;
}

type ResumedPlace = Pick<WorldSession, 'regionId' | 'position' | 'arrivalFacing'>;

/** Reads what may have changed since it was cached. */
const READ_AGAIN = { forceRefetch: true, subscribe: false } as const;

/** The session as it's saved now, or null after telling the user why there is none. */
async function readSession(dispatch: AppDispatch, ids: SessionIds): Promise<WorldSession | null> {
	const { data: session, isError } = await dispatch(sessionsApi.endpoints.session.initiate(ids, READ_AGAIN));
	if (isError) return null;
	if (!session) dispatch(toastShown('World session unavailable'));
	return session ?? null;
}

export const visitsApi = serverApi.injectEndpoints({
	endpoints: (build) => ({
		/** Opens a world for the player: puts them back where their session left them, and reads the world and the region around them. */
		visit: build.query<WorldVisit, VisitedWorld>({
			queryFn: async ({ worldId, sessionId }, { dispatch }, _options, request) => {
				const refuse = (message = ''): { error: ServerError } => {
					if (message) dispatch(toastShown(message));
					return { error: { status: null, message, errors: null, retryIn: null } };
				};
				const { data: world, isError: isWorldMissing } = await dispatch(worldsApi.endpoints.world.initiate(worldId, READ_AGAIN));
				if (!world || isWorldMissing) return refuse();

				let session: WorldSession | null = null;
				if (sessionId !== null) {
					const saved = await readSession(dispatch, { worldId, sessionId });
					if (!saved) return refuse();
					const { data: place, error } = await request({ url: route('worlds.sessions.resume', sessionParams({ worldId, sessionId })), method: 'POST', failure: 'Failed to load world' });
					if (error) return { error };
					session = { ...saved, ...place as ResumedPlace };
				}

				const regionId = session ? session.regionId : world.spawnRegionId;
				if (!regionId) return refuse('This world has no spawn point yet.');
				const { data: region, isError: isRegionMissing } = await dispatch(regionsApi.endpoints.region.initiate({ worldId, regionId }, READ_AGAIN));
				if (!region || isRegionMissing) return refuse();
				if (!region.environmentUrl) return refuse('This region has no environment asset.');

				return { data: { regionId, arrivalFacing: session?.arrivalFacing ?? null, enteredAt: Date.now(), session } };
			},
			// Opening the session again starts from what was saved, never from this visit.
			keepUnusedDataFor: 0,
		}),
	}),
});

export const { useVisitQuery } = visitsApi;

/** Opens the session again, which puts the player where the server has them. Gives whether that worked. */
const visitReopened = (ids: SessionIds, onLeave: () => void) => async (dispatch: AppDispatch): Promise<boolean> => {
	onLeave();
	const { isError } = await dispatch(visitsApi.endpoints.visit.initiate(ids, READ_AGAIN));
	return !isError;
};

/**
 * Takes the player to the region they arrived in, once it has been read. The
 * server already has them there, so when it can't be read the session is
 * opened again. `onLeave` runs right before the region they were in goes
 * away. Gives whether they got there.
 */
export const regionEntered = (ids: SessionIds, { regionId, facing }: RegionArrival, onLeave: () => void) => async (dispatch: AppDispatch): Promise<boolean> => {
	const [region, session] = await Promise.all([
		dispatch(regionsApi.endpoints.region.initiate({ worldId: ids.worldId, regionId }, READ_AGAIN)),
		readSession(dispatch, ids),
	]);
	if (region.isError || !session) return dispatch(visitReopened(ids, onLeave));

	onLeave();
	dispatch(visitsApi.util.updateQueryData('visit', ids, () => ({ regionId, arrivalFacing: facing, enteredAt: Date.now(), session })));
	return true;
};

/**
 * Opens the session again unless the server has the player in the region they
 * see. The answer to a trip can get lost after the server moved them.
 */
export const failedTripChecked = (ids: SessionIds, onLeave: () => void) => async (dispatch: AppDispatch, getState: () => RootState): Promise<void> => {
	const session = await readSession(dispatch, ids);
	const { data: visit } = visitsApi.endpoints.visit.select(ids)(getState());
	if (visit && session?.regionId !== visit.regionId) await dispatch(visitReopened(ids, onLeave));
};

const sessionChanged = (ids: SessionIds, change: (session: WorldSession) => void) => (dispatch: AppDispatch): void => {
	dispatch(visitsApi.util.updateQueryData('visit', ids, ({ session }) => { if (session) change(session); }));
};

export const creatorUnlocked = (ids: SessionIds): ReturnType<typeof sessionChanged> => sessionChanged(ids, (session) => { session.creatorUnlocked = true; });

export const shimmeringChanged = (ids: SessionIds, shimmeringResidentIds: number[], fakeShimmeringResidentIds: number[]): ReturnType<typeof sessionChanged> => sessionChanged(ids, (session) => {
	Object.assign(session, { shimmeringResidentIds, fakeShimmeringResidentIds });
});

export const residentFrozen = (ids: SessionIds, residentId: number, isFrozen: boolean): ReturnType<typeof sessionChanged> => sessionChanged(ids, (session) => {
	const others = session.frozenResidentIds.filter((id) => id !== residentId);
	session.frozenResidentIds = isFrozen ? [...others, residentId] : others;
});

/** Shows a resident where they are in the session now, or where the world has them when there is no state. */
export const residentPlaced = (ids: SessionIds, residentId: number, state: ResidentState | null): ReturnType<typeof sessionChanged> => sessionChanged(ids, (session) => {
	const states = { ...session.residentStates };
	if (state) states[residentId] = state;
	else delete states[residentId];
	session.residentStates = states;
});

export const objectStateChanged = (ids: SessionIds, changed: SessionObjectState): ReturnType<typeof sessionChanged> => sessionChanged(ids, (session) => {
	const others = session.objectStates.filter(({ regionId, objectId }) => regionId !== changed.regionId || objectId !== changed.objectId);
	session.objectStates = [...others, changed];
});
