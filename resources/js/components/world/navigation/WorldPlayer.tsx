import { useEffect, useMemo, useState } from 'react';
import type { RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import SpotBeacons from '../environment/SpotBeacons.tsx';
import FirstPersonController from './FirstPersonController.tsx';
import FocusTracker from './FocusTracker.tsx';
import LocationTracker from './LocationTracker.tsx';
import PassageTracker from './PassageTracker.tsx';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { PlayerActivities, PlayerLocation } from '../../../hooks/world/usePlayerActivities.ts';
import type { CurrentWorld, Passage, Point, WorldObject } from '../../../types/world.ts';
import type { LoadedEnvironment } from '../environment/WorldEnvironment.tsx';
import type { MovementMode } from './playerMotion.ts';

const NOTHING: never[] = [];

interface PlayerViewTrackerProps {
	viewRef: LiveWorld['playerView'];
	playerState: LiveWorld['playerState'];
}

function PlayerViewTracker({ viewRef, playerState }: PlayerViewTrackerProps) {
	useFrame(({ camera }) => {
		const foot = playerState.current?.footPosition;
		if (foot) viewRef.current = { ...foot, yaw: camera.rotation.y };
	});

	return null;
}

interface WorldPlayerProps {
	world: CurrentWorld;
	environment: LoadedEnvironment;
	live: LiveWorld;
	startPosition?: Point | null;
	startFacing?: number | null;
	enabled: boolean;
	flying: boolean;
	fastWalk: boolean;
	activities: PlayerActivities;
	focusedObjectId: string | null;
	focusLabelRef: RefObject<HTMLDivElement | null>;
	onPositionChange: (foot: Point) => void;
	onMovementChange: (mode: MovementMode) => void;
	onLocationChange: (location: PlayerLocation) => void;
	onEnterPassage: (passage: Passage) => void;
	onFocusChange: (object: WorldObject | null) => void;
}

/**
 * The player in the world: how they move and look around, and what they come
 * across, which is the zone they are in, the passage they walk into and the
 * object in front of them. `activities` is what usePlayerActivities returns.
 */
export default function WorldPlayer({ world, environment, live, startPosition = null, startFacing = null, enabled, flying, fastWalk, activities, focusedObjectId, focusLabelRef, onPositionChange, onMovementChange, onLocationChange, onEnterPassage, onFocusChange }: WorldPlayerProps) {
	const { playerState, playerView, playerCommands, navigation, occupiedSpots } = live;
	const { collisionWorld } = environment;
	const { layout } = world;
	const [nearbyObjectIds, setNearbyObjectIds] = useState<string[]>(NOTHING);
	const linkedPassageIds = useMemo(() => new Set((world.links ?? NOTHING).map((link) => link.passageId)), [world.links]);
	const spawnPosition = useMemo(
		() => (startPosition ? collisionWorld.restorePlayerPosition(startPosition, environment.spawnPosition) : environment.spawnPosition),
		[startPosition, collisionWorld, environment.spawnPosition],
	);

	useEffect(() => {
		playerCommands.current?.setFlying(flying);
	}, [playerCommands, flying]);
	useEffect(() => {
		playerCommands.current?.setFastWalk(fastWalk);
	}, [playerCommands, fastWalk]);

	return (
		<>
			<FirstPersonController
				collisionWorld={collisionWorld}
				navigation={navigation}
				spawnPosition={spawnPosition}
				spawnYaw={startFacing === null ? null : startFacing + Math.PI}
				enabled={enabled}
				playerState={playerState}
				playerCommands={playerCommands}
				onPositionChange={onPositionChange}
				onMovementChange={onMovementChange}
				onGetUpIntent={activities.getUp}
				onMoveIntent={activities.cancel}
				onBlockedByObject={activities.bumpInto}
			/>
			<PlayerViewTracker viewRef={playerView} playerState={playerState} />
			<LocationTracker layout={layout} playerState={playerState} onLocationChange={onLocationChange} />
			<PassageTracker passages={layout?.passages ?? NOTHING} linkedPassageIds={linkedPassageIds} playerState={playerState} enabled={enabled} onEnter={onEnterPassage} />
			<FocusTracker layout={layout} playerState={playerState} enabled={enabled} labelRef={focusLabelRef} onFocusChange={onFocusChange} onNearbyChange={setNearbyObjectIds} watchedObjectId={activities.cardObjectId} onWatchedOutOfReach={activities.closeCard} />
			<SpotBeacons layout={layout} focusedObjectId={focusedObjectId} nearbyIds={nearbyObjectIds} occupiedSpots={occupiedSpots} collisionWorld={collisionWorld} />
		</>
	);
}
