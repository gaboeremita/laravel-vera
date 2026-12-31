import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { Vector3 } from 'three';
import type { ActionResult, Outline, Point, Resident, ResidentPose } from '../../types/world.ts';
import type { WorldCollision } from '../../components/world/navigation/collisionCheck.ts';
import type { StuckCheck } from '../../components/world/navigation/stuckCheck.ts';
import type { NavigationGrid } from '../../components/world/navigation/worldNavigation.ts';
import type { ResidentCommands, SpotUse } from '../../components/world/residents/residentActions.ts';
import type { ReadyClips } from '../../components/world/residents/residentLocomotion.ts';
import type { ResidentStance } from '../../components/world/residents/residentStance.ts';
import type { Route } from '../../components/world/residents/routeFollowing.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import type { ResidentBody } from './useResidentBody.ts';
import type { ResidentPosing } from './useResidentPoses.ts';
import { CHARACTER_RADIUS, SWIM_DEPTH } from '../../components/world/navigation/collisionCheck.ts';
import { stackTier } from '../../components/world/navigation/spotOccupancy.ts';
import { insideOutline } from '../../components/world/navigation/worldLocation.ts';
import { facingAngleForMovement } from '../../components/world/residents/residentMotion.ts';
import { describeStance, dropPlacement, groundUnder, heldSpot, letGoOfSpot, placeAt, restingHeight, seatSurface } from '../../components/world/residents/residentStance.ts';
import { createFollowing, createWalk, findWay } from '../../components/world/residents/routeFollowing.ts';
import { inTalkingReach } from '../../components/world/residents/talkingReach.ts';

const ACTIVITY_HOLD_MS = 6000;
const POOL_EDGE_REACH = 0.6;
const MIN_WANDER_MS = 30000;
const MAX_WANDER_MS = 60000;
const MIN_WANDER_PAUSE_MS = 2000;
const MAX_WANDER_PAUSE_MS = 5000;
const MIN_WANDER_DISTANCE = 1.5;
const MAX_WANDER_DISTANCE = 7;
const MAX_WANDER_STEP = 0.5;
const WANDER_ATTEMPTS = 12;

const COMPLETED: ActionResult = { outcome: 'completed', reason: null };
const REPLACED = { outcome: 'interrupted', reason: 'a new action replaced it' } as const;
const failed = (reason: string): ActionResult => ({ outcome: 'failed', reason });
const NOT_MAPPED = failed('still mapping this place');

const between = (min: number, max: number) => min + Math.random() * (max - min);
const wait = (milliseconds: number) => new Promise<void>((resolve) => { setTimeout(resolve, milliseconds); });

interface WanderArea {
	grid: NavigationGrid;
	collisionWorld: WorldCollision;
	origin: Vector3;
	outline: Outline | null;
	y: number | null;
	isSwimming: boolean;
}

interface ResidentCommandsOptions {
	loaded: boolean;
	resident: Resident;
	bodyRef: RefObject<ResidentBody | null>;
	stanceRef: RefObject<ResidentStance>;
	clipsRef: RefObject<ReadyClips>;
	posing: ResidentPosing;
	stuckCheck: StuckCheck;
	greetingPose: ResidentPose | null;
	live: LiveWorld;
	collisionWorld: WorldCollision;
	isChatting: boolean;
}

function isDeep(collisionWorld: WorldCollision, point: Point): boolean {
	const surface = collisionWorld.waterSurfaceAbove(point.x, point.z, point.y);
	return surface !== null && surface - point.y > SWIM_DEPTH;
}

/** A random place inside an outline, or around `origin` on the same level and in the water if that is where it is. */
function pickWanderSpot({ grid, collisionWorld, origin, outline, y, isSwimming }: WanderArea): Point | null {
	const candidate = () => {
		if (outline) {
			const xs = outline.map(([x]) => x);
			const zs = outline.map(([, z]) => z);
			const x = between(Math.min(...xs), Math.max(...xs));
			const z = between(Math.min(...zs), Math.max(...zs));
			return insideOutline(outline, x, z) ? { x, z } : null;
		}
		const angle = Math.random() * Math.PI * 2;
		const distance = between(MIN_WANDER_DISTANCE, MAX_WANDER_DISTANCE);
		return { x: origin.x + Math.cos(angle) * distance, z: origin.z + Math.sin(angle) * distance };
	};
	const fits = (spot: Point) => outline !== null || (Math.abs(spot.y - origin.y) <= MAX_WANDER_STEP && (!isSwimming || isDeep(collisionWorld, spot)));

	for (let attempt = 0; attempt < WANDER_ATTEMPTS; attempt++) {
		const place = candidate();
		const spot = place && grid.nearestPoint({ ...place, y: y ?? origin.y });
		if (spot && fits(spot)) return spot;
	}
	return null;
}

/**
 * Puts what a resident can be told to do in `live.residentCommands`. An
 * action resolves to how it ended, { outcome, reason }, and a new one
 * interrupts the one under way.
 */
export default function useResidentCommands({ loaded, resident, bodyRef, stanceRef, clipsRef, posing, stuckCheck, greetingPose, live, collisionWorld, isChatting }: ResidentCommandsOptions): void {
	const { navigation, residentCommands, occupiedSpots } = live;

	useEffect(() => {
		stanceRef.current.facesUser = isChatting;
	}, [isChatting, stanceRef]);

	useEffect(() => {
		if (!loaded || !bodyRef.current) return undefined;
		const { group } = bodyRef.current;
		const stance = stanceRef.current;
		let turn = 0;
		let running: ((result: ActionResult) => void) | null = null;

		const interrupt = (reason: string) => {
			const result: ActionResult = { outcome: 'interrupted', reason };
			const { route } = stance;
			turn++;
			running?.(result);
			running = null;
			stance.route = null;
			route?.resolve(result);
		};
		/** Resolves when the work does, or as interrupted once another action takes over. */
		const interruptible = (work: Promise<ActionResult>) => new Promise<ActionResult>((resolve) => {
			running = resolve;
			void work.then((result) => {
				if (running !== resolve) return;
				running = null;
				resolve(result);
			});
		});
		const performActivity = (poseName: string | null) => interruptible((async () => {
			const pose = poseName ? await posing.play(poseName) : null;
			if (!pose?.played) await wait(ACTIVITY_HOLD_MS);
			return COMPLETED;
		})());

		const standUp = async () => {
			const approach = letGoOfSpot(stance)?.approach;
			// The ground below a seat's approach can lie inside the seat's own base.
			if (approach) await placeAt(stance, group, collisionWorld.isBodyStuck(group.position.clone().copy(approach)) ? navigation.current?.standingPointNear(approach) ?? approach : approach, group.rotation.y);
			// Standing where no route starts, such as on top of a seat, they step down to ground that leads somewhere.
			const grid = navigation.current;
			const ground = grid?.isStranded(group.position) ? grid.standingPointNear(group.position) : null;
			if (ground) await placeAt(stance, group, ground, group.rotation.y);
		};
		/** Interrupts what is under way and stands up for a new action; false when yet another one took over meanwhile. */
		const startOver = async () => {
			interrupt(REPLACED.reason);
			const own = turn;
			await standUp();
			return own === turn;
		};

		const takeRoute = (route: Route) => new Promise<ActionResult>((resolve) => { stance.route = Object.assign(route, { resolve }); });
		const walkTo = async (target: Point, options: { near?: boolean; towardUser?: boolean } = {}) => {
			const destination = { target, ...options };
			const grid = navigation.current;
			if (!grid) return NOT_MAPPED;
			const path = findWay(grid, group.position, destination, stance.isSwimming);
			return path ? takeRoute(createWalk(destination, path)) : failed('there is no way to get there from here');
		};
		const canTalkAcross = (from: Point, to: Point) => inTalkingReach(from, to, (eye, other) => collisionWorld.hasLineOfSight(eye, other));

		const sitOn = async ({ spotId, activityId, position, approach, facing, posture, onLeave }: Omit<SpotUse, 'poseName'>): Promise<ActionResult> => {
			if (!await startOver()) return REPLACED;
			const own = turn;
			const arrival = await walkTo(approach, { near: true });
			if (arrival.outcome !== 'completed') return arrival;
			const ground = group.position.clone();
			const hipsHeight = posture === 'standing' ? undefined : clipsRef.current.get(posture)?.hipsHeight;
			const place: Point = hipsHeight === undefined ? ground : { x: position.x, y: restingHeight(seatSurface({ position }), hipsHeight, stackTier(occupiedSpots.current, spotId, resident.id)), z: position.z };
			const isPlaced = await placeAt(stance, group, place, facingAngleForMovement(Math.sin(facing), Math.cos(facing)) ?? group.rotation.y);
			if (!isPlaced || own !== turn) return REPLACED;
			stance.spot = heldSpot({ spotId, activityId, approach: ground, surfaceY: hipsHeight === undefined ? undefined : seatSurface({ position }), appliedY: place.y, onLeave });
			return COMPLETED;
		};

		const commands: ResidentCommands = {
			teleport: (position, facing = 0) => {
				interrupt('the creator moved them');
				letGoOfSpot(stance);
				dropPlacement(stance);
				stuckCheck.reset();
				group.position.set(position.x, position.y + stance.floatOffset, position.z);
				group.rotation.y = facing;
			},
			carry: () => {
				const origin = { position: stance.spot?.approach ?? groundUnder(stance, group), facing: group.rotation.y };
				commands.teleport(origin.position, origin.facing);
				stance.isCarried = true;
				return origin;
			},
			release: () => {
				stance.isCarried = false;
			},
			goTo: async (target, { near = false, towardUser = false } = {}) => {
				stance.restsAtEdge = towardUser && stance.isSwimming;
				return await startOver() ? walkTo(target, { near, towardUser }) : REPLACED;
			},
			follow: async (getTarget) => (await startOver() ? takeRoute(createFollowing(getTarget)) : REPLACED),
			isFollowing: () => stance.route?.follows === true,
			stop: () => {
				interrupt('told to stop');
				return Promise.resolve(COMPLETED);
			},
			faceToward: ({ x, z }) => {
				stance.faceTarget = { x, z };
			},
			talk: (seconds) => {
				stance.talkingUntil = Math.max(stance.talkingUntil, performance.now() / 1000 + seconds);
			},
			inTalkingReach: (target) => canTalkAcross(group.position, target),
			approach: async (target) => {
				if (!await startOver()) return REPLACED;
				const grid = navigation.current;
				if (!grid) return NOT_MAPPED;
				const path = grid.findPathWhere(group.position, (point) => canTalkAcross(point, target));
				return path ? takeRoute(createWalk({ target, near: true }, path)) : failed('there is no way to get close to them');
			},
			use: async ({ poseName, ...spot }) => {
				if (stance.spot?.spotId === spot.spotId) {
					interrupt(REPLACED.reason);
					stance.heldPose = null;
				} else {
					const seated = await sitOn(spot);
					if (seated.outcome !== 'completed') return seated;
				}
				stance.posture = spot.posture;
				if (stance.spot) stance.spot.activityId = spot.activityId;
				return performActivity(poseName);
			},
			zone: async ({ activityId, posture, poseName }) => {
				if (stance.spot?.spotId || posture !== stance.posture) {
					if (!await startOver()) return REPLACED;
					if (posture !== 'standing') {
						stance.spot = heldSpot({ spotId: null, activityId, approach: group.position.clone() });
						stance.posture = posture;
					}
				} else {
					interrupt(REPLACED.reason);
					stance.heldPose = null;
				}
				if (stance.spot) stance.spot.activityId = activityId;
				return performActivity(poseName);
			},
			swimToEdge: async () => {
				interrupt(REPLACED.reason);
				if (!stance.isSwimming) return failed('not in the water');
				const grid = navigation.current;
				if (!grid) return NOT_MAPPED;
				const path = grid.findPathWhere(group.position, (point) => isDeep(collisionWorld, point) && collisionWorld.isBodyBlocked(point, point, CHARACTER_RADIUS + POOL_EDGE_REACH));
				const edge = path?.at(-1);
				if (!path || !edge) return failed('there is no side of the pool within reach');
				stance.restsAtEdge = true;
				return takeRoute(createWalk({ target: edge }, path));
			},
			wander: async ({ outline = null, y = null } = {}) => {
				if (!await startOver()) return REPLACED;
				const grid = navigation.current;
				if (!grid) return NOT_MAPPED;
				const around: WanderArea = { grid, collisionWorld, origin: group.position.clone(), outline, y, isSwimming: stance.isSwimming };
				const until = performance.now() + between(MIN_WANDER_MS, MAX_WANDER_MS);
				let walks = 0;
				while (performance.now() < until) {
					const spot = pickWanderSpot(around);
					if (!spot) break;
					const walk = await walkTo(spot);
					if (walk.outcome === 'interrupted') return walk;
					if (walk.outcome === 'completed') walks++;
					const pause = await interruptible(wait(between(MIN_WANDER_PAUSE_MS, MAX_WANDER_PAUSE_MS)).then(() => COMPLETED));
					if (pause.outcome === 'interrupted') return pause;
				}
				return walks > 0 ? COMPLETED : failed('found nowhere to wander to from here');
			},
			hold: (milliseconds) => {
				interrupt(REPLACED.reason);
				return interruptible(wait(milliseconds).then(() => COMPLETED));
			},
			pose: (name, posture) => interruptible(posing.play(name, posture).then(() => COMPLETED)),
			gesture: (name) => posing.play(name),
			greet: () => {
				if (greetingPose) void posing.play(greetingPose.name);
			},
			react: (name) => {
				stance.facesUser = true;
				void posing.play(name);
			},
			posture: () => stance.posture,
			bodyState: () => ({ posture: stance.posture, spotId: stance.spot?.spotId ?? null, activityId: stance.spot?.activityId ?? null, pose: stance.heldPose?.name ?? null }),
			state: () => describeStance(stance, group),
		};

		const registry = residentCommands.current;
		registry.set(resident.id, commands);
		return () => {
			registry.delete(resident.id);
			interrupt('the user left');
		};
	}, [loaded, resident.id, bodyRef, stanceRef, clipsRef, posing, stuckCheck, greetingPose, navigation, residentCommands, occupiedSpots, collisionWorld]);
}
