import { useCallback, useMemo, useState } from 'react';
import { skipToken } from '@reduxjs/toolkit/query/react';
import type { CurrentWorld, ObjectState, Region, Resident, WorldSession } from '../../types/world.ts';
import { failureReason } from '../../utils/failureReason.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { toastShown } from '../../store/toasts.ts';
import { useRegionQuery } from '../../store/world/regions.ts';
import { useVisitQuery } from '../../store/world/visits.ts';
import type { VisitedWorld } from '../../store/world/visits.ts';
import { useWorldQuery } from '../../store/world/worlds.ts';

interface CurrentWorldState {
	world: CurrentWorld | null;
	region: Region | null;
	session: WorldSession | null;
	status: 'loading' | 'entering' | 'ready' | 'error';
	/** Changes every time the player comes into a region, to build its scene anew. */
	enteredAt: number | null;
	arrivalFacing: number | null;
	objectStates: Record<string, ObjectState>;
	residentNames: Map<number, string>;
	allResidents: Resident[];
	handleReady: () => void;
	handleSceneError: (error: unknown) => void;
}

/** The visit has just read the world and the region, and reading them again would only delay the scene. */
const AS_VISITED = { refetchOnMountOrArgChange: false };
const NOBODY: Resident[] = [];

/**
 * The world the player is in: the region around them with the residents who
 * are there now, and the open session with its saved state. `status` goes
 * from loading to entering once the region is known, and to ready once its
 * scene has loaded.
 */
export default function useCurrentWorld({ worldId, sessionId }: VisitedWorld): CurrentWorldState {
	const dispatch = useAppDispatch();
	const { currentData: visit, isError } = useVisitQuery({ worldId, sessionId });
	const { currentData: worldData } = useWorldQuery(visit ? worldId : skipToken, AS_VISITED);
	const { currentData: region = null } = useRegionQuery(visit ? { worldId, regionId: visit.regionId } : skipToken, AS_VISITED);
	const [readyVisit, setReadyVisit] = useState<number | null>(null);
	const [failedVisit, setFailedVisit] = useState<number | null>(null);
	const session = visit?.session ?? null;
	const enteredAt = visit?.enteredAt ?? null;

	const handleReady = useCallback(() => setReadyVisit(enteredAt), [enteredAt]);
	const handleSceneError = useCallback((error: unknown) => {
		dispatch(toastShown(failureReason(error, 'Failed to initialize world')));
		setFailedVisit(enteredAt);
	}, [dispatch, enteredAt]);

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

	const sceneStatus = () => {
		if (isError) return 'error';
		if (!world) return 'loading';
		if (failedVisit === enteredAt) return 'error';
		return readyVisit === enteredAt ? 'ready' : 'entering';
	};

	return {
		world, region, session, status: sceneStatus(), enteredAt, objectStates, residentNames,
		arrivalFacing: visit?.arrivalFacing ?? null,
		allResidents: worldData?.residents ?? NOBODY,
		handleReady, handleSceneError,
	};
}
