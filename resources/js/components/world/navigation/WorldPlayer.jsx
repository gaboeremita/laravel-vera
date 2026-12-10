import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import SpotBeacons from '../environment/SpotBeacons.jsx';
import FirstPersonController from './FirstPersonController.jsx';
import FocusTracker from './FocusTracker.jsx';
import LocationTracker from './LocationTracker.jsx';
import PassageTracker from './PassageTracker.jsx';

const NOTHING = [];

function PlayerViewTracker({ viewRef, playerState }) {
	useFrame(({ camera }) => {
		const foot = playerState.current?.footPosition;
		if (foot) viewRef.current = { ...foot, yaw: camera.rotation.y };
	});

	return null;
}

/**
 * The player in the world: how they move and look around, and what they come
 * across, which is the zone they are in, the passage they walk into and the
 * object in front of them. `activities` is what usePlayerActivities returns.
 */
export default function WorldPlayer({ world, environment, live, startPosition = null, startFacing = null, enabled, flying, fastWalk, activities, focusedObjectId, focusLabelRef, onPositionChange, onMovementChange, onLocationChange, onEnterPassage, onFocusChange }) {
	const { playerState, playerView, playerCommands, navigation, occupiedSpots } = live;
	const { collisionWorld } = environment;
	const { layout } = world;
	const [nearbyObjectIds, setNearbyObjectIds] = useState(NOTHING);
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
