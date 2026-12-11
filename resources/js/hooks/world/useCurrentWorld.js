import { useCallback, useEffect, useMemo, useState } from 'react';
import { route } from 'ziggy-js';
import { api, readJson } from '../../utils/api.js';

const fetchRegion = async (worldId, regionId) => readJson(await api.get(route('worlds.regions.show', { world: worldId, region: regionId })));

async function fetchSession(worldId, sessionId) {
	const sessions = await readJson(await api.get(route('worlds.sessions.index', { world: worldId })));
	return sessions.find((session) => String(session.id) === String(sessionId)) ?? null;
}

/**
 * The world the player is in: the region around them with the residents who
 * are there now, and the open session with its saved state. `status` goes
 * from loading to entering once the region is known, and to ready once its
 * scene has loaded.
 */
export default function useCurrentWorld({ worldId, sessionId, addToast }) {
	const [worldData, setWorldData] = useState(null);
	const [region, setRegion] = useState(null);
	const [loadedSession, setLoadedSession] = useState(null);
	const [arrivalFacing, setArrivalFacing] = useState(null);
	const [status, setStatus] = useState('loading');

	useEffect(() => {
		let superseded = false;
		const resumeSession = async () => {
			const found = await fetchSession(worldId, sessionId);
			if (!found) throw new Error('World session unavailable');
			return { ...found, ...await readJson(await api.post(route('worlds.sessions.resume', { world: worldId, session: sessionId }))) };
		};
		const load = async () => {
			try {
				const data = await readJson(await api.get(route('worlds.show', { world: worldId })));
				const session = sessionId ? await resumeSession() : null;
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
				addToast(error.message || 'Failed to load world', 'error');
				setStatus('error');
			}
		};
		void load();
		return () => {
			superseded = true;
		};
	}, [addToast, worldId, sessionId]);

	/** Moves the player to the region an arrival names; `onLeave` runs right before it replaces the one they are in. */
	const enterRegion = useCallback(async (arrival, onLeave) => {
		const [nextRegion, session] = await Promise.all([fetchRegion(worldId, arrival.regionId), fetchSession(worldId, sessionId)]);
		onLeave();
		setLoadedSession(session);
		setArrivalFacing(arrival.facing);
		setRegion(nextRegion);
		setStatus('entering');
	}, [worldId, sessionId]);

	const handleReady = useCallback(() => setStatus('ready'), []);
	const handleSceneError = useCallback((error) => {
		addToast(error?.message || 'Failed to initialize world', 'error');
		setStatus('error');
	}, [addToast]);

	const changeSession = useCallback((change) => setLoadedSession((current) => current && { ...current, ...change(current) }), []);
	const setShimmering = useCallback((shimmeringResidentIds, fakeShimmeringResidentIds) => changeSession(() => ({ shimmeringResidentIds, fakeShimmeringResidentIds })), [changeSession]);
	const setFrozen = useCallback((residentId, frozen) => changeSession(({ frozenResidentIds = [] }) => {
		const others = frozenResidentIds.filter((id) => id !== residentId);
		return { frozenResidentIds: frozen ? [...others, residentId] : others };
	}), [changeSession]);
	/** Where a resident is in this session; null puts them back where the world has them. */
	const setResidentState = useCallback((residentId, state) => changeSession(({ residentStates }) => {
		const states = { ...residentStates, [residentId]: state };
		if (state === null) delete states[residentId];
		return { residentStates: states };
	}), [changeSession]);
	const applyObjectState = useCallback(({ regionId, objectId, state }) => changeSession(({ objectStates = [] }) => ({
		objectStates: [...objectStates.filter((entry) => entry.regionId !== regionId || entry.objectId !== objectId), { regionId, objectId, state }],
	})), [changeSession]);

	const session = sessionId && String(loadedSession?.id) === String(sessionId) ? loadedSession : null;
	const residentStates = session?.residentStates;
	const world = useMemo(() => {
		if (!worldData || !region) return null;
		const residents = worldData.residents.filter((resident) => (residentStates?.[resident.id]?.regionId ?? resident.regionId) === region.id);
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
