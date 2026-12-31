import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { createCrossingTracker, floorAt, zoneAt, zoneChain } from './worldLocation.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { PlayerLocation } from '../../../hooks/world/usePlayerActivities.ts';
import type { RegionLayout } from '../../../types/world.ts';
import type { CrossingTracker } from './worldLocation.ts';

const CHECK_INTERVAL_SECONDS = 0.15;
const CROSSING_DEBOUNCE_MS = 2000;

interface LocationTrackerProps {
	layout: RegionLayout;
	playerState: LiveWorld['playerState'];
	onLocationChange: (location: PlayerLocation) => void;
}

/** Reports the user's zone and floor whenever either changes. */
export default function LocationTracker({ layout, playerState, onLocationChange }: LocationTrackerProps) {
	const tracker = useRef<CrossingTracker>(null);
	const sinceCheck = useRef(CHECK_INTERVAL_SECONDS);
	const lastFloorId = useRef<string | null | undefined>(undefined);
	const hasZones = (layout?.zones?.length ?? 0) > 0;

	useEffect(() => {
		tracker.current = createCrossingTracker({ debounceMs: CROSSING_DEBOUNCE_MS });
		lastFloorId.current = undefined;
	}, [layout]);

	useFrame((_, delta) => {
		if (!hasZones || !tracker.current) return;
		sinceCheck.current += delta;
		if (sinceCheck.current < CHECK_INTERVAL_SECONDS) return;
		sinceCheck.current = 0;
		const foot = playerState.current?.footPosition;
		if (!foot) return;
		const floor = floorAt(layout, foot.y);
		const zone = zoneAt(layout, foot);
		const crossing = tracker.current.update(zone?.id ?? null, performance.now());
		const floorChanged = (floor?.id ?? null) !== lastFloorId.current;
		if (!crossing.changed && !floorChanged) return;
		lastFloorId.current = floor?.id ?? null;
		onLocationChange({ floor, zone, zoneChain: zone ? zoneChain(layout, zone) : [], announce: crossing.announce });
	});

	return null;
}
