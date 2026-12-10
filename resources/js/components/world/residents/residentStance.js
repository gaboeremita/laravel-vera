import { LEAVE_WATER_DEPTH, SWIM_DEPTH } from '../navigation/collisionCheck.js';
import { lerpAngle } from '../navigation/angles.js';
import { RESTING_POSTURES } from '../navigation/playerPostures.js';
import { STACK_HEIGHT, claimSpot, releaseSpot, stackTier } from '../navigation/spotOccupancy.js';

const PLACEMENT_SECONDS = 0.4;
const SEAT_CLEARANCE = 0.1;
const SWIM_HIPS_BELOW_SURFACE = 0.25;
const TREAD_HIPS_BELOW_SURFACE = 0.55;

const pointOf = ({ x, y, z }) => ({ x, y, z });

/**
 * How a resident holds themselves from one frame to the next: their posture,
 * the spot they rest on, the pose they hold, where they are being put or
 * walking to, and who they face.
 */
export function createStance() {
	return {
		posture: 'standing', spot: null, heldPose: null, placement: null, route: null,
		isCarried: false, isSwimming: false, restsAtEdge: false, water: { surface: null },
		facesUser: false, faceTarget: null, talkingUntil: 0, floatOffset: 0,
	};
}

export function isResting({ posture }) {
	return RESTING_POSTURES.includes(posture);
}

/** Where the body stands, without the height it floats at. */
export function groundUnder(stance, group) {
	return { ...pointOf(group.position), y: group.position.y - stance.floatOffset };
}

/**
 * A spot in use: `approach` is where the body stands up again, `surfaceY` the
 * height its hips rest at, and `appliedY` the height it was last put at.
 */
export function heldSpot({ spotId, activityId, approach, surfaceY, appliedY = null, onLeave = null }) {
	return { spotId, activityId, approach, surfaceY, appliedY, onLeave };
}

export function seatSurface(spot) {
	return spot.position.y + SEAT_CLEARANCE;
}

/** Stands the resident up where they are and gives back the spot they held. */
export function letGoOfSpot(stance) {
	const { spot } = stance;
	Object.assign(stance, { spot: null, posture: 'standing', heldPose: null });
	spot?.onLeave?.();
	return spot;
}

/** Glides the body to a place. Resolves to whether it got there: something else may move it first. */
export function placeAt(stance, group, position, rotation) {
	return new Promise((resolve) => {
		stance.placement = { elapsed: 0, fromPosition: group.position.clone(), toPosition: position, fromRotation: group.rotation.y, toRotation: rotation, resolve };
	});
}

export function dropPlacement(stance) {
	const { placement } = stance;
	stance.placement = null;
	placement?.resolve(false);
}

export function stepPlacement(stance, group, delta) {
	const { placement } = stance;
	if (!placement) return;
	placement.elapsed += delta;
	const progress = Math.min(placement.elapsed / PLACEMENT_SECONDS, 1);
	group.position.lerpVectors(placement.fromPosition, placement.toPosition, progress);
	group.rotation.y = lerpAngle(placement.fromRotation, placement.toRotation, progress);
	if (progress < 1) return;
	stance.placement = null;
	placement.resolve(true);
}

/** Where the body's root goes for its hips to rest on a spot, with one body per tier beneath it. */
export function restingHeight(surfaceY, hipsHeight, tier) {
	return surfaceY - hipsHeight + tier * STACK_HEIGHT;
}

/**
 * Keeps the body at the height its spot asks for. `postureHips` is how high
 * the hips are in the posture's own clip, and `idleHips` in the one playing
 * now; the body eases up or down when they differ, or when somebody joins or
 * leaves a shared spot.
 */
export function settleOnSpot(stance, group, { postureHips, idleHips = postureHips, occupiedSpots, residentId }) {
	const { spot } = stance;
	if (spot?.surfaceY === undefined || postureHips === undefined) return;
	const { position } = group;
	const height = restingHeight(spot.surfaceY, idleHips, stackTier(occupiedSpots, spot.spotId, residentId));
	if (spot.appliedY === null) {
		position.y = height;
		spot.appliedY = height;
	}
	if (stance.placement || Math.abs(height - spot.appliedY) <= 0.001) return;
	spot.appliedY = height;
	void placeAt(stance, group, { x: position.x, y: height, z: position.z }, group.rotation.y);
}

/** Notices when the body goes into deep water or comes out; the depth is measured again only when it moved. */
export function checkWater(stance, position, collisionWorld, isAtEdge) {
	const { water } = stance;
	if (water.x !== position.x || water.y !== position.y || water.z !== position.z) {
		Object.assign(water, pointOf(position), { surface: collisionWorld.waterSurfaceAbove(position.x, position.z, position.y) });
	}
	const depth = water.surface === null ? 0 : water.surface - position.y;
	const swam = stance.isSwimming;
	stance.isSwimming = isAtEdge || depth > (swam ? LEAVE_WATER_DEPTH : SWIM_DEPTH);
	if (stance.isSwimming && !swam) {
		letGoOfSpot(stance);
		stance.posture = 'swimming';
	} else if (!stance.isSwimming && swam && stance.posture === 'swimming') {
		stance.posture = 'standing';
	}
}

/** How far above the bottom a swimmer's root goes for their hips to sit just under the surface. */
export function swimHeight({ groundY, waterSurface, hipsHeight, isMoving }) {
	if (hipsHeight === undefined || waterSurface === null) return 0;
	return Math.max(0, waterSurface - (isMoving ? SWIM_HIPS_BELOW_SURFACE : TREAD_HIPS_BELOW_SURFACE) - hipsHeight - groundY);
}

/** What the session keeps of how a resident was. */
export function describeStance(stance, group) {
	return {
		position: groundUnder(stance, group),
		rotation: { y: group.rotation.y },
		spotId: stance.spot?.spotId ?? null,
		activityId: stance.spot?.activityId ?? null,
		posture: stance.posture,
		exitPosition: stance.spot?.approach ? pointOf(stance.spot.approach) : null,
	};
}

/**
 * Puts a body that just loaded back into the resting posture it was saved in.
 * Its spot takes it back whatever its capacity, since it was already there,
 * and the height is worked out again once the posture's clip has loaded.
 */
export function restoreStance(stance, saved, { layout, collisionWorld, occupiedSpots, residentId }) {
	if (!saved || !isResting(saved)) return;
	const { spotId = null } = saved;
	const layoutSpot = spotId && (layout?.objects ?? []).flatMap((object) => object.spots).find((spot) => spot.id === spotId);
	if (spotId) claimSpot(occupiedSpots, { id: spotId, capacity: Infinity }, residentId);
	stance.posture = saved.posture;
	stance.spot = heldSpot({
		spotId,
		activityId: saved.activityId ?? null,
		// A spot's approach sits at seat height, and they stand up onto the ground beneath it.
		approach: saved.exitPosition ? collisionWorld.groundBelow(saved.exitPosition) : null,
		surfaceY: layoutSpot ? seatSurface(layoutSpot) : undefined,
		onLeave: spotId && (() => releaseSpot(occupiedSpots, spotId, residentId)),
	});
}

/** Ends whatever was under way in a body about to be unloaded. A spot held standing up is given back, since only resting postures are restored. */
export function leaveBody(stance, reason) {
	const { route } = stance;
	if (!isResting(stance)) letGoOfSpot(stance);
	dropPlacement(stance);
	Object.assign(stance, { posture: 'standing', spot: null, heldPose: null, route: null, isSwimming: false, restsAtEdge: false, floatOffset: 0 });
	route?.resolve({ outcome: 'interrupted', reason });
}
