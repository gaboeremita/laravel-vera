import { useCallback, useEffect, useMemo, useState } from 'react';
import { route } from 'ziggy-js';
import type { CurrentWorld, ObjectState, Point, Region, Resident, ResidentState, SessionObjectState, World, WorldSession } from '../../types/world.ts';
import { api, readJson } from '../../utils/api.ts';
import { failureReason } from '../../utils/reportChange.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';

type Id = number | string;

/** Where the player comes into a region, and what they face. */
export interface RegionArrival {
	regionId: number;
	position: Point;
	facing: number;
}

interface CurrentWorldOptions {
	worldId: Id;
	sessionId: Id | null;
}

interface CurrentWorldState {
	world: CurrentWorld | null;
	region: Region | null;
	session: WorldSession | null;
	status: 'loading' | 'entering' | 'ready' | 'error';
	arrivalFacing: number | null;
	objectStates: Record<string, ObjectState>;
	residentNames: Map<number, string>;
	allResidents: Resident[];
	isSessionLoaded: boolean;
	/** Moves the player to the region an arrival names; `onLeave` runs right before it replaces the one they are in. */
	enterRegion: (arrival: RegionArrival, onLeave: () => void) => Promise<void>;
	handleReady: () => void;
	handleSceneError: (error: unknown) => void;
	setShimmering: (shimmeringResidentIds: number[], fakeShimmeringResidentIds: number[]) => void;
	setFrozen: (residentId: number, frozen: boolean) => void;
	/** Where a resident is in this session; null puts them back where the world has them. */
	setResidentState: (residentId: number, state: ResidentState | null) => void;
	applyObjectState: (objectState: SessionObjectState) => void;
}

const fetchRegion = async (worldId: Id, regionId: number) => readJson<Region>(await api.get(route('worlds.regions.show', { world: worldId, region: regionId })));

async function fetchSession(worldId: Id, sessionId: Id | null): Promise<WorldSession | null> {
	const sessions = await readJson<WorldSession[]>(await api.get(route('worlds.sessions.index', { world: worldId })));
	return sessions.find((session) => String(session.id) === String(sessionId)) ?? null;
}

/**
 * The world the player is in: the region around them with the residents who
 * are there now, and the open session with its saved state. `status` goes
 * from loading to entering once the region is known, and to ready once its
 * scene has loaded.
 */
export default function useCurrentWorld({ worldId, sessionId }: CurrentWorldOptions): CurrentWorldState {
	const dispatch = useAppDispatch();
	const [worldData, setWorldData] = useState<World | null>(null);
	const [region, setRegion] = useState<Region | null>(null);
	const [loadedSession, setLoadedSession] = useState<WorldSession | null>(null);
	const [arrivalFacing, setArrivalFacing] = useState<number | null>(null);
	const [status, setStatus] = useState<CurrentWorldState['status']>('loading');

	useEffect(() => {
		let superseded = false;
		const resumeSession = async (id: Id): Promise<WorldSession> => {
			const found = await fetchSession(worldId, id);
			if (!found) throw new Error('World session unavailable');
			return { ...found, ...await readJson<Pick<WorldSession, 'regionId' | 'position' | 'arrivalFacing'>>(await api.post(route('worlds.sessions.resume', { world: worldId, session: id }))) };
		};
		const load = async () => {
			try {
				const data = await readJson<World>(await api.get(route('worlds.show', { world: worldId })));
				const session = sessionId ? await resumeSession(sessionId) : null;
				const regionId = session ? session.regionId : data.spawnRegionId;
				if (!regionId) throw new Error('This world has no spawn point yet.');
				const regionData = await fetchRegion(worldId, regionId);
				if (!regionData.environmentUrl) throw new Error('This region has no environment asset.');
				if (superseded) return;

				setLoadedSession(session);
				setArrivalFacing(session?.arrivalFacing ?? null);
				setWorldData(data);
				setRegion(regionData);
				setStatus('entering');
			} catch (error) {
				if (superseded) return;
				dispatch(toastShown(failureReason(error, 'Failed to load world'), 'error'));
				setStatus('error');
			}
		};
		void load();
		return () => {
			superseded = true;
		};
	}, [dispatch, worldId, sessionId]);

	const enterRegion = useCallback(async (arrival: RegionArrival, onLeave: () => void) => {
		const [nextRegion, session] = await Promise.all([fetchRegion(worldId, arrival.regionId), fetchSession(worldId, sessionId)]);
		onLeave();
		setLoadedSession(session);
		setArrivalFacing(arrival.facing);
		setRegion(nextRegion);
		setStatus('entering');
	}, [worldId, sessionId]);

	const handleReady = useCallback(() => setStatus('ready'), []);
	const handleSceneError = useCallback((error: unknown) => {
		dispatch(toastShown(failureReason(error, 'Failed to initialize world'), 'error'));
		setStatus('error');
	}, [dispatch]);

	const changeSession = useCallback((change: (session: WorldSession) => Partial<WorldSession>) => setLoadedSession((current) => current && { ...current, ...change(current) }), []);
	const setShimmering = useCallback((shimmeringResidentIds: number[], fakeShimmeringResidentIds: number[]) => changeSession(() => ({ shimmeringResidentIds, fakeShimmeringResidentIds })), [changeSession]);
	const setFrozen = useCallback((residentId: number, frozen: boolean) => changeSession(({ frozenResidentIds }) => {
		const others = frozenResidentIds.filter((id) => id !== residentId);
		return { frozenResidentIds: frozen ? [...others, residentId] : others };
	}), [changeSession]);
	const setResidentState = useCallback((residentId: number, state: ResidentState | null) => changeSession(({ residentStates }) => {
		const states = { ...residentStates };
		if (state === null) delete states[residentId];
		else states[residentId] = state;
		return { residentStates: states };
	}), [changeSession]);
	const applyObjectState = useCallback(({ regionId, objectId, state }: SessionObjectState) => changeSession(({ objectStates }) => ({
		objectStates: [...objectStates.filter((entry) => entry.regionId !== regionId || entry.objectId !== objectId), { regionId, objectId, state }],
	})), [changeSession]);

	const session = sessionId && String(loadedSession?.id) === String(sessionId) ? loadedSession : null;
	const residentStates = session?.residentStates;
	const world = useMemo(() => {
		if (!worldData || !region) return null;
		const residents = (worldData.residents ?? []).filter((resident) => (residentStates?.[resident.id]?.regionId ?? resident.regionId) === region.id);
		return { ...region, id: worldData.id, regionId: region.id, residents };
	}, [worldData, region, residentStates]);
	const residentNames = useMemo(() => new Map((world?.residents ?? []).map((resident) => [resident.id, resident.assistant.name])), [world]);
	const allObjectStates = session?.objectStates;
	const objectStates = useMemo(() => Object.fromEntries((allObjectStates ?? [])
		.filter((entry) => entry.regionId === region?.id)
		.map((entry) => [entry.objectId, entry.state])), [allObjectStates, region?.id]);

	return {
		world, region, session, status, arrivalFacing, objectStates, residentNames,
		allResidents: worldData?.residents ?? [],
		isSessionLoaded: sessionId ? session !== null : loadedSession === null,
		enterRegion, handleReady, handleSceneError,
		setShimmering, setFrozen, setResidentState, applyObjectState,
	};
}
