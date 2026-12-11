import { angleBetween } from '../navigation/angles.js';
import { RESTING_POSTURES } from '../navigation/playerPostures.js';

/**
 * The turn that makes a VRM model face -Z inside the resident's body: VRM 0.x files
 * already face -Z, VRM 1.0 files face +Z.
 */
export function modelYaw(metaVersion) {
	return metaVersion === '0' ? 0 : Math.PI;
}

const ANGLE_EPSILON = 1e-9;

/**
 * A resident's body faces local -Z once modelYaw() has turned the model. This
 * converts horizontal travel into the rotation that puts that front in the
 * travel direction; it deliberately has no camera dependency.
 */
export function facingAngleForMovement(dx, dz) {
	if (dx === 0 && dz === 0) return null;

	const angle = Math.atan2(-dx, -dz);
	// Directions from sin/cos of a spot's facing carry rounding error, which would wrap a tiny negative angle to 2π.
	if (Math.abs(angle) < ANGLE_EPSILON) return 0;

	return angle < 0 ? angle + Math.PI * 2 : angle;
}

export function turnTowardsAngle(currentAngle, targetAngle, maxTurn) {
	return currentAngle + Math.max(-maxTurn, Math.min(maxTurn, angleBetween(currentAngle, targetAngle)));
}

/**
 * World movement owns the avatar's position. Strip translation tracks from a
 * locomotion clip so embedded Mixamo/VRMA root motion cannot pull the model
 * backwards at the end of each cycle.
 */
export function makeClipInPlace(clip) {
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
export function shouldFaceUser({ requested, inConversation, routing = false, placing = false, restingOnSpot = false, wandering = false }) {
	return requested && inConversation && !routing && !placing && !restingOnSpot && !wandering;
}

export function headingToward(from, to) {
	return facingAngleForMovement(to.x - from.x, to.z - from.z);
}

const SPOKEN_WORDS_PER_SECOND = 2.5;
const MIN_SPEAKING_SECONDS = 1.5;
const MAX_SPEAKING_SECONDS = 20;

/** How long saying a line takes when there is no voice to time it by. */
export function speakingSeconds(text) {
	const words = (text ?? '').trim().split(/\s+/).filter(Boolean).length;
	if (words === 0) return 0;
	return Math.min(MAX_SPEAKING_SECONDS, Math.max(MIN_SPEAKING_SECONDS, words / SPOKEN_WORDS_PER_SECOND));
}

/**
 * Whether a one-off pose fades out the resident's idle clip while it plays, so
 * the two never average and the pose shows at full strength.
 */
export function fadesIdleForPose({ idle, pose }) {
	return Boolean(idle) && idle !== pose;
}

const MIN_IDLE_MS = 10000;
const MAX_IDLE_MS = 30000;

/**
 * How long a resident waits before deciding their next step; resting on
 * something they settle in, so they decide half as often. A resident with
 * their own pace, { min, max } in seconds, waits within it wherever they are.
 */
export function idleWait(posture = 'standing', random = Math.random, pace = null) {
	if (pace) return (pace.min + random() * (pace.max - pace.min)) * 1000;
	const wait = MIN_IDLE_MS + random() * (MAX_IDLE_MS - MIN_IDLE_MS);
	return RESTING_POSTURES.includes(posture) ? wait * 2 : wait;
}
