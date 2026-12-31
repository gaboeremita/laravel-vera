import type { AnimationAction, AnimationClip } from 'three';
import type { Posture } from '../../../types/assistants.ts';
import type { DecisionPace, GroundPoint } from '../../../types/world.ts';
import { angleBetween } from '../navigation/angles.ts';
import { isRestingPosture } from '../navigation/playerPostures.ts';

interface FacingUser {
	requested: boolean;
	inConversation: boolean;
	routing?: boolean;
	placing?: boolean;
	restingOnSpot?: boolean;
	wandering?: boolean;
}

/**
 * The turn that makes a VRM model face -Z inside the resident's body: VRM 0.x files
 * already face -Z, VRM 1.0 files face +Z.
 */
export function modelYaw(metaVersion: string | undefined): number {
	return metaVersion === '0' ? 0 : Math.PI;
}

const ANGLE_EPSILON = 1e-9;

/**
 * A resident's body faces local -Z once modelYaw() has turned the model. This
 * converts horizontal travel into the rotation that puts that front in the
 * travel direction; it deliberately has no camera dependency.
 */
export function facingAngleForMovement(dx: number, dz: number): number | null {
	if (dx === 0 && dz === 0) return null;

	const angle = Math.atan2(-dx, -dz);
	// Directions from sin/cos of a spot's facing carry rounding error, which would wrap a tiny negative angle to 2π.
	if (Math.abs(angle) < ANGLE_EPSILON) return 0;

	return angle < 0 ? angle + Math.PI * 2 : angle;
}

export function turnTowardsAngle(currentAngle: number, targetAngle: number, maxTurn: number): number {
	return currentAngle + Math.max(-maxTurn, Math.min(maxTurn, angleBetween(currentAngle, targetAngle)));
}

/**
 * World movement owns the avatar's position. Strip translation tracks from a
 * locomotion clip so embedded Mixamo/VRMA root motion cannot pull the model
 * backwards at the end of each cycle.
 */
export function makeClipInPlace(clip: AnimationClip): AnimationClip {
	const inPlaceClip = clip.clone();
	inPlaceClip.tracks = inPlaceClip.tracks.filter((track) => !track.name.endsWith('.position'));
	return inPlaceClip;
}

/**
 * A resident turns to the user when asked to (as a conversation opens, and
 * as they strike a pose in it), once they are still: not walking a route, not
 * being placed, and not holding a seat, bed or lounger, whose direction they
 * keep.
 */
export function shouldFaceUser({ requested, inConversation, routing = false, placing = false, restingOnSpot = false, wandering = false }: FacingUser): boolean {
	return requested && inConversation && !routing && !placing && !restingOnSpot && !wandering;
}

export function headingToward(from: GroundPoint, to: GroundPoint): number | null {
	return facingAngleForMovement(to.x - from.x, to.z - from.z);
}

const SPOKEN_WORDS_PER_SECOND = 2.5;
const MIN_SPEAKING_SECONDS = 1.5;
const MAX_SPEAKING_SECONDS = 20;

/** How long saying a line takes when there is no voice to time it by. */
export function speakingSeconds(text: string | null | undefined): number {
	const words = (text ?? '').trim().split(/\s+/).filter(Boolean).length;
	if (words === 0) return 0;
	return Math.min(MAX_SPEAKING_SECONDS, Math.max(MIN_SPEAKING_SECONDS, words / SPOKEN_WORDS_PER_SECOND));
}

/**
 * Whether a one-off pose fades out the resident's idle clip while it plays, so
 * the two never average and the pose shows at full strength.
 */
export function fadesIdleForPose({ idle, pose }: { idle: AnimationAction | null; pose: AnimationAction }): boolean {
	return Boolean(idle) && idle !== pose;
}

const MIN_IDLE_MS = 10000;
const MAX_IDLE_MS = 30000;

/**
 * How long a resident waits before deciding their next step; resting on
 * something they settle in, so they decide half as often. A resident with
 * their own pace waits within it wherever they are.
 */
export function idleWait(posture: Posture = 'standing', random = Math.random, pace: DecisionPace | null = null): number {
	if (pace) return (pace.min + random() * (pace.max - pace.min)) * 1000;
	const wait = MIN_IDLE_MS + random() * (MAX_IDLE_MS - MIN_IDLE_MS);
	return isRestingPosture(posture) ? wait * 2 : wait;
}
