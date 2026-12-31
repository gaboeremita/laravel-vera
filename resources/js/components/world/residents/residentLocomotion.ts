import type { AnimationAction, Group } from 'three';
import type { GroundPoint, Point } from '../../../types/world.ts';
import { MAX_MOVEMENT_DELTA, CHARACTER_RADIUS } from '../navigation/collisionCheck.ts';
import type { WorldCollision } from '../navigation/collisionCheck.ts';
import { angleBetween } from '../navigation/angles.ts';
import { headingToward, shouldFaceUser, turnTowardsAngle } from './residentMotion.ts';
import { isResting } from './residentStance.ts';
import type { ResidentStance } from './residentStance.ts';
import { distanceToEnd } from './routeFollowing.ts';
import type { ResidentClip } from './worldMotionPoses.ts';

type ClipName = ResidentClip['name'];

/** A clip ready to play, and how high it holds the hips when it moves them. */
export interface ReadyClip {
	action: AnimationAction;
	hipsHeight: number | undefined;
}

export type ReadyClips = Map<ClipName, ReadyClip>;

type Phase = 'idle' | 'turning' | 'starting' | 'walking' | 'stopping' | 'edge';

/** The body as it is in one frame, and what is asked of it. */
interface LocomotionFrame {
	group: Group;
	stance: ResidentStance;
	clips: ReadyClips;
	collisionWorld: WorldCollision;
	elapsed: number;
	delta: number;
	roams: boolean;
	isChatting: boolean;
	user: Point | null;
	idleAction: AnimationAction | null;
	isPosing: boolean;
	isReturning: boolean;
}

export interface Locomotion {
	step: (frame: LocomotionFrame) => boolean;
	/** The clip the body is in apart from any pose played over it. */
	readonly action: AnimationAction | null;
	readonly isWalking: boolean;
	readonly isAtEdge: boolean;
	/** Starts over standing still, for a new body with clips of its own. */
	reset: () => void;
}

const ROAM_SPEED = 0.3;
const ROAM_ACCELERATION = 0.18;
const ROAM_DECELERATION_SECONDS = 1.2;
const ROAM_TURN = 1.4;
const MIN_ROAM_SECONDS = 4;
const MAX_ROAM_SECONDS = 7;
const MIN_IDLE_SECONDS = 2;
const MAX_IDLE_SECONDS = 4;
const ROUTE_SPEED = 1.0;
const ROUTE_ACCELERATION = 2.0;
const ROUTE_TURN_SPEED = Math.PI * 2;
const ROUTE_ARRIVAL_SLOWDOWN = 0.8;
const SWIM_SPEED_FACTOR = 0.6;
const TURN_SPEED = Math.PI * 4;
const FACING_TOLERANCE = 0.03;
const TURNED_TOLERANCE = 0.05;
const MIN_STEP = 0.0001;
const POOL_EDGE_REACH = 0.6;
const BLEND_SECONDS = 0.2;
const IDLE_BLEND_SECONDS = 0.4;

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Holds a clip on its last frame, where a clip that plays once would let go of the body. */
function holdLastFrame(action: AnimationAction) {
	const end = action.getClip().duration;
	if (action.time < end - 0.001 && action.isRunning()) return;
	action.enabled = true;
	action.paused = true;
	action.time = end;
	action.setEffectiveWeight(1);
}

/**
 * How a resident gets around: they stand, turn, set off, walk and stop, and
 * rest at the side when they swim up to the edge of a pool. `step` runs one
 * frame of it, moving the body and crossfading into the clip that fits, and
 * returns whether the body moved.
 */
export function createLocomotion(): Locomotion {
	let phase: Phase = 'idle';
	let endsAt = 0;
	let velocity = 0;
	let heading = 0;
	let action: AnimationAction | null = null;

	const crossfadeTo = (next: AnimationAction | null, seconds = BLEND_SECONDS) => {
		if (!next || next === action) return;
		next.reset().play();
		if (action) next.crossFadeFrom(action, seconds, false);
		action = next;
	};

	const walk = ({ group, collisionWorld }: LocomotionFrame, targetVelocity: number, acceleration: number, seconds: number) => {
		const change = targetVelocity - velocity;
		velocity += Math.sign(change) * Math.min(Math.abs(change), acceleration * seconds);
		const distance = velocity * seconds;
		const { x, z } = group.position;
		collisionWorld.move(group.position, -Math.sin(group.rotation.y) * distance, -Math.cos(group.rotation.y) * distance);
		const moved = Math.hypot(group.position.x - x, group.position.z - z) > MIN_STEP;
		return { moved, blocked: !moved && distance > MIN_STEP };
	};

	const step = (frame: LocomotionFrame) => {
		const { group, stance, clips, collisionWorld, elapsed, delta, roams, isChatting, user, idleAction, isPosing, isReturning } = frame;
		const seconds = Math.min(delta, MAX_MOVEMENT_DELTA);
		const route = stance.route?.moving ? stance.route : null;
		const moves = Boolean(route) || roams;
		const clip = (name: ClipName) => clips.get(name)?.action ?? null;
		const movingAction = (stance.isSwimming ? clip('swim') : null) ?? clip('walk');

		const begin = (nextPhase: Phase, clipName: ClipName) => {
			const transition = stance.isSwimming ? null : clip(clipName);
			crossfadeTo(transition);
			phase = nextPhase;
			endsAt = elapsed + (transition?.getClip().duration ?? 0);
		};
		const beginIdle = () => {
			velocity = 0;
			const { position } = group;
			const edge = stance.isSwimming && !moves ? clip('swimToEdge') : null;
			if (edge && (stance.restsAtEdge || collisionWorld.isBodyBlocked(position, position, CHARACTER_RADIUS + POOL_EDGE_REACH))) {
				stance.restsAtEdge = false;
				phase = 'edge';
				crossfadeTo(edge);
				return;
			}
			phase = 'idle';
			endsAt = elapsed + between(MIN_IDLE_SECONDS, MAX_IDLE_SECONDS);
			crossfadeTo(idleAction);
		};
		/** Turns toward a point, and returns whether the body faces it now. */
		const turnToward = (point: GroundPoint) => {
			const toward = headingToward(group.position, point);
			if (toward === null) return true;
			group.rotation.y = turnTowardsAngle(group.rotation.y, toward, TURN_SPEED * seconds);
			return Math.abs(angleBetween(group.rotation.y, toward)) < FACING_TOLERANCE;
		};

		if (phase === 'edge') {
			const edge = clip('swimToEdge');
			if (moves) {
				phase = 'idle';
				endsAt = 0;
			} else if (action !== edge) crossfadeTo(edge);
			else if (edge) holdLastFrame(edge);
		}
		if (!moves && ['turning', 'starting', 'walking'].includes(phase)) {
			begin('stopping', 'walkStop');
			velocity = 0;
		}
		if (phase === 'stopping' && elapsed >= endsAt) beginIdle();
		if (phase === 'idle') {
			if (endsAt === 0) beginIdle();
			if (route && route.heading !== null) {
				phase = 'turning';
				heading = route.heading;
			} else if (roams && elapsed >= endsAt) {
				phase = 'turning';
				heading = group.rotation.y + (Math.random() - 0.5) * ROAM_TURN;
			}
		}

		if (phase === 'idle') {
			if (!isPosing) crossfadeTo(idleAction, IDLE_BLEND_SECONDS);
			const keepsDirection = Boolean(stance.spot) && isResting(stance);
			if (user && shouldFaceUser({ requested: stance.facesUser, inConversation: isChatting, routing: Boolean(route), placing: Boolean(stance.placement), restingOnSpot: keepsDirection }) && turnToward(user)) stance.facesUser = false;
			if (stance.faceTarget && !route && !stance.placement && !keepsDirection && turnToward(stance.faceTarget)) stance.faceTarget = null;
		}
		if (phase === 'turning') {
			if (route && route.heading !== null) heading = route.heading;
			group.rotation.y = turnTowardsAngle(group.rotation.y, heading, TURN_SPEED * seconds);
			if (Math.abs(angleBetween(group.rotation.y, heading)) < TURNED_TOLERANCE) begin('starting', 'walkStart');
		}
		if (phase === 'starting' && elapsed >= endsAt) {
			phase = 'walking';
			velocity = 0;
			endsAt = elapsed + between(MIN_ROAM_SECONDS, MAX_ROAM_SECONDS);
			crossfadeTo(movingAction);
		}

		let moved = false;
		if (phase === 'walking' && roams) {
			const remaining = endsAt - elapsed;
			const walked = walk(frame, ROAM_SPEED * Math.min(1, Math.max(remaining, 0) / ROAM_DECELERATION_SECONDS), ROAM_ACCELERATION, seconds);
			moved = walked.moved;
			if (walked.blocked || remaining <= 0) begin('stopping', 'walkStop');
		}
		if (phase === 'walking' && route) {
			// Turning toward the next point before walking keeps them from swinging wide into door frames at corners.
			if (route.heading !== null) group.rotation.y = turnTowardsAngle(group.rotation.y, route.heading, ROUTE_TURN_SPEED * seconds);
			const alignment = route.heading === null ? 1 : Math.max(0, Math.cos(route.heading - group.rotation.y)) ** 2;
			const slowdown = Math.min(1, Math.max(0.3, distanceToEnd(route, group.position) / ROUTE_ARRIVAL_SLOWDOWN));
			moved = walk(frame, ROUTE_SPEED * (stance.isSwimming ? SWIM_SPEED_FACTOR : 1) * alignment * slowdown, ROUTE_ACCELERATION, seconds).moved;
		}
		if (moved && phase === 'walking' && !isPosing && !isReturning) crossfadeTo(movingAction);
		return moved;
	};

	return {
		step,
		get action() { return action; },
		get isWalking() { return phase === 'walking'; },
		get isAtEdge() { return phase === 'edge'; },
		reset() {
			phase = 'idle';
			endsAt = 0;
			velocity = 0;
			heading = 0;
			action = null;
		},
	};
}
