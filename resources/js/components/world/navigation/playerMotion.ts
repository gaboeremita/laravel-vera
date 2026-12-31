import type { GroundPoint, Point } from '../../../types/world.ts';
import { LEAVE_WATER_DEPTH, SWIM_DEPTH } from './collisionCheck.ts';

export type MovementMode = 'walking' | 'running' | 'crouching' | 'swimming';

interface MovementInput {
	current: MovementMode;
	runHeld: boolean;
	crouchToggled: boolean;
	waterDepth: number;
	moving?: boolean;
}

export const WALK_SPEED = 3.5;
export const STANDING_EYE_HEIGHT = 1.6;
export const CROUCHING_EYE_HEIGHT = 1.05;
const SWIM_EYE_ABOVE_SURFACE = 0.12;
const SWIM_BOB_AMPLITUDE = 0.02;
const SWIM_BOB_HZ = 0.5;
const WALKING_FOV = 70;
const RUNNING_FOV = 76;

const SPEED_FACTORS: Record<MovementMode, number> = { walking: 1, running: 2, crouching: 0.5, swimming: 0.55 };

export function nextMovementMode({ current, runHeld, crouchToggled, waterDepth, moving = true }: MovementInput): MovementMode {
	const inWater = current === 'swimming' ? waterDepth > LEAVE_WATER_DEPTH : waterDepth > SWIM_DEPTH;
	if (inWater) return 'swimming';
	if (crouchToggled && waterDepth <= LEAVE_WATER_DEPTH) return 'crouching';
	return runHeld && moving ? 'running' : 'walking';
}

export const FAST_WALK_MULTIPLIER = 4;
export const FLY_VERTICAL_SPEED = 6;

export function movementSpeed(mode: MovementMode, fast = false): number {
	return WALK_SPEED * SPEED_FACTORS[mode] * (fast ? FAST_WALK_MULTIPLIER : 1);
}

/** One step of free flight: across along the direction, up or down while rising or descending is held. */
export function flyingStep(position: Point, direction: GroundPoint, rising: boolean, descending: boolean, step: number): Point {
	const vertical = (rising ? 1 : 0) - (descending ? 1 : 0);
	return {
		x: position.x + direction.x * step,
		y: position.y + vertical * FLY_VERTICAL_SPEED * step,
		z: position.z + direction.z * step,
	};
}

export function eyeHeightFor(mode: MovementMode): number {
	return mode === 'crouching' ? CROUCHING_EYE_HEIGHT : STANDING_EYE_HEIGHT;
}

export function swimEyeY(surfaceY: number, timeSeconds: number, reducedMotion: boolean): number {
	const bob = reducedMotion ? 0 : SWIM_BOB_AMPLITUDE * Math.sin(2 * Math.PI * SWIM_BOB_HZ * timeSeconds);
	return surfaceY + SWIM_EYE_ABOVE_SURFACE + bob;
}

export function targetFov(mode: MovementMode, reducedMotion: boolean): number {
	return mode === 'running' && !reducedMotion ? RUNNING_FOV : WALKING_FOV;
}

export const JUMP_HEIGHT = 1.1;
export const GRAVITY = 20;
const MAX_LANDING_DIP = 0.14;
const LANDING_DIP_PER_SPEED = 0.014;

export function jumpVelocity(): number {
	return Math.sqrt(2 * GRAVITY * JUMP_HEIGHT);
}

export function canJump({ mode, seated, airborne }: { mode: MovementMode; seated: boolean; airborne: boolean }): boolean {
	return !seated && !airborne && mode !== 'swimming';
}

/** How far the view dips on landing, deeper after longer falls. */
export function landingDip(fallSpeed: number, reducedMotion: boolean): number {
	if (reducedMotion) return 0;
	return Math.min(MAX_LANDING_DIP, Math.abs(fallSpeed) * LANDING_DIP_PER_SPEED);
}
