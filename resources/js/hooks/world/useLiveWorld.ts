import { useCallback, useRef } from 'react';
import type { RefObject } from 'react';
import type { AudioListener } from 'three';
import type { WorldCollision } from '../../components/world/navigation/collisionCheck.ts';
import type { MovementMode } from '../../components/world/navigation/playerMotion.ts';
import { fullSpotIds, stackedSpots } from '../../components/world/navigation/spotOccupancy.ts';
import type { NavigationGrid } from '../../components/world/navigation/worldNavigation.ts';
import type { ResidentCommands } from '../../components/world/residents/residentActions.ts';
import type { VisualDetail } from '../../components/world/residents/residentDetail.ts';
import type { Posture } from '../../types/assistants.ts';
import type { BodyState, GroundPoint, OccupiedSpots, PlayerView, Point, RegionLayout, RestingPosture, Spot } from '../../types/world.ts';

/** Where and how the player is. `approach` is where they stand up from the spot they are on. */
export interface PlayerState {
	footPosition: Point;
	movement: MovementMode;
	posture: Posture | 'crouching';
	spotId: string | null;
	activityId: string | null;
	approach: Point | null;
}

/** What moves the player besides their own keys. The ones that take a while resolve once they are over. */
export interface PlayerCommands {
	settleOnSpot: (seat: { spot: Spot; posture: RestingPosture; getTier?: () => number }) => Promise<void>;
	getUp: () => Promise<void>;
	faceToward: (point: GroundPoint) => Promise<void>;
	setActivity: (activity: { spotId?: string; activityId?: string }) => void;
	setFlying: (on: boolean) => void;
	setFastWalk: (on: boolean) => void;
	teleport: (position: Point, facing?: number | null) => void;
}

interface Positions {
	user?: Point;
	residents: Record<number, Point>;
}

/** What a request about a resident tells the server of the world at this moment. */
interface WorldMoment {
	positions: Positions;
	residentPosture: Posture;
	residentState: BodyState | null;
	userState: Pick<PlayerState, 'posture' | 'spotId' | 'activityId'> | null;
	occupiedSpots: string[];
	stackedSpots: { spotId: string; holders: string[] }[];
}

export interface LiveWorld {
	playerState: RefObject<PlayerState | null>;
	playerView: RefObject<PlayerView | null>;
	playerCommands: RefObject<PlayerCommands | null>;
	residentPositions: RefObject<Map<number, Point>>;
	residentCommands: RefObject<Map<number, ResidentCommands>>;
	/** Plays a recording where a resident stands, and resolves to how many seconds it lasts, or to null when it can't be played there. */
	residentVoices: RefObject<Map<number, (audio: Blob) => Promise<number | null>>>;
	residentDetails: RefObject<Map<number, VisualDetail>>;
	audioListener: RefObject<AudioListener | null>;
	occupiedSpots: RefObject<OccupiedSpots>;
	navigation: RefObject<NavigationGrid | null>;
	collisionWorld: RefObject<WorldCollision | null>;
	getPositions: () => Positions;
	getResidentPosition: (residentId: number) => Point | null;
	/** A step behind the player, where somebody who follows them walks to. */
	getFollowTarget: () => Point | null;
	getFollowerIds: () => number[];
	describeFor: (residentId: number) => WorldMoment;
	forgetRegion: () => void;
}

/**
 * Everything in the world that moves between renders: where the player and
 * the residents are, the commands that move them, the spots they hold, the
 * ground they walk on, and how much of each resident is drawn. The scene keeps
 * it up to date; the page and its hooks read it.
 */
export default function useLiveWorld(layout: RegionLayout | null | undefined): LiveWorld {
	const playerState = useRef<PlayerState | null>(null);
	const playerView = useRef<PlayerView | null>(null);
	const playerCommands = useRef<PlayerCommands | null>(null);
	const residentPositions = useRef(new Map<number, Point>());
	const residentCommands = useRef(new Map<number, ResidentCommands>());
	const residentVoices = useRef(new Map<number, (audio: Blob) => Promise<number | null>>());
	const residentDetails = useRef(new Map<number, VisualDetail>());
	const audioListener = useRef<AudioListener | null>(null);
	const occupiedSpots = useRef<OccupiedSpots>(new Map());
	const navigation = useRef<NavigationGrid | null>(null);
	const collisionWorld = useRef<WorldCollision | null>(null);

	const getPositions = useCallback((): Positions => {
		const residents = Object.fromEntries([...residentPositions.current].map(([residentId, { x, y, z }]) => [residentId, { x, y, z }]));
		const foot = playerState.current?.footPosition;
		return foot ? { user: { ...foot }, residents } : { residents };
	}, []);

	const getResidentPosition = useCallback((residentId: number) => residentPositions.current.get(residentId) ?? null, []);

	const getFollowTarget = useCallback(() => {
		const view = playerView.current;
		return view ? { x: view.x + Math.sin(view.yaw), y: view.y, z: view.z + Math.cos(view.yaw) } : null;
	}, []);

	const getFollowerIds = useCallback(() => [...residentCommands.current].filter(([, commands]) => commands.isFollowing()).map(([residentId]) => residentId), []);

	const describeFor = useCallback((residentId: number): WorldMoment => {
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
