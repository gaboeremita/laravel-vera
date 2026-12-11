import { useCallback, useRef } from 'react';
import { fullSpotIds, stackedSpots } from '../../components/world/navigation/spotOccupancy.js';

/**
 * Everything in the world that moves between renders: where the player and
 * the residents are, the commands that move them, the spots they hold, the
 * ground they walk on, and how much of each resident is drawn. The scene keeps
 * it up to date; the page and its hooks read it.
 */
export default function useLiveWorld(layout) {
	const playerState = useRef(null);
	const playerView = useRef(null);
	const playerCommands = useRef(null);
	const residentPositions = useRef(new Map());
	const residentCommands = useRef(new Map());
	const residentVoices = useRef(new Map());
	const residentDetails = useRef(new Map());
	const audioListener = useRef(null);
	const occupiedSpots = useRef(new Map());
	const navigation = useRef(null);
	const collisionWorld = useRef(null);

	const getPositions = useCallback(() => {
		const residents = Object.fromEntries([...residentPositions.current].map(([residentId, { x, y, z }]) => [residentId, { x, y, z }]));
		const foot = playerState.current?.footPosition;
		return foot ? { user: { ...foot }, residents } : { residents };
	}, []);

	const getResidentPosition = useCallback((residentId) => residentPositions.current.get(residentId) ?? null, []);

	/** A step behind the player, where somebody who follows them walks to. */
	const getFollowTarget = useCallback(() => {
		const view = playerView.current;
		return view ? { x: view.x + Math.sin(view.yaw), y: view.y, z: view.z + Math.cos(view.yaw) } : null;
	}, []);

	const getFollowerIds = useCallback(() => [...residentCommands.current].filter(([, commands]) => commands.isFollowing()).map(([residentId]) => residentId), []);

	/** What a request about a resident tells the server of the world at this moment. */
	const describeFor = useCallback((residentId) => {
		const commands = residentCommands.current.get(residentId);
		const player = playerState.current;
		return {
			positions: getPositions(),
			residentPosture: commands?.posture() ?? 'standing',
			residentState: commands?.bodyState() ?? null,
			userState: player && { posture: player.posture, spotId: player.spotId, activityId: player.activityId },
			occupiedSpots: fullSpotIds(occupiedSpots.current, layout, residentId),
			stackedSpots: stackedSpots(occupiedSpots.current),
		};
	}, [getPositions, layout]);

	const forgetRegion = useCallback(() => {
		residentPositions.current.clear();
		occupiedSpots.current.clear();
	}, []);

	return {
		playerState, playerView, playerCommands, residentPositions, residentCommands, residentVoices, residentDetails, audioListener, occupiedSpots, navigation, collisionWorld,
		getPositions, getResidentPosition, getFollowTarget, getFollowerIds, describeFor, forgetRegion,
	};
}
