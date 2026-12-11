import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group } from 'three';
import { checkWater, createStance, describeStance, dropPlacement, heldSpot, isResting, leaveBody, letGoOfSpot, placeAt, restoreStance, settleOnSpot, stepPlacement, swimHeight } from '../../../resources/js/components/world/residents/residentStance.js';

const RESIDENT = 5;
const layout = { objects: [{ spots: [{ id: 'sofa', position: { x: 1, y: 0.4, z: 1 } }] }] };
const solidGround = { groundBelow: ({ x, z }) => ({ x, y: 0, z }) };
const seated = { posture: 'sitting', spotId: 'sofa', activityId: 'sit', exitPosition: { x: 2, y: 0.5, z: 1 } };

const restored = (saved, occupiedSpots = new Map()) => {
	const stance = createStance();
	restoreStance(stance, saved, { layout, collisionWorld: solidGround, occupiedSpots, residentId: RESIDENT });
	return stance;
};

test('a glide moves the body to the place and resolves once it is there', async () => {
	const stance = createStance();
	const group = new Group();
	const arrived = placeAt(stance, group, { x: 2, y: 0, z: 0 }, Math.PI / 2);
	stepPlacement(stance, group, 0.2);
	assert.ok(Math.abs(group.position.x - 1) < 1e-6);
	stepPlacement(stance, group, 0.2);
	assert.deepEqual([group.position.x, group.rotation.y, stance.placement], [2, Math.PI / 2, null]);
	assert.equal(await arrived, true);
});

test('a glide something else replaces resolves to not having arrived', async () => {
	const stance = createStance();
	const arrived = placeAt(stance, new Group(), { x: 2, y: 0, z: 0 }, 0);
	dropPlacement(stance);
	assert.equal(await arrived, false);
});

test('letting go of a spot stands the resident up and gives it back once', () => {
	const stance = createStance();
	let givenBack = 0;
	Object.assign(stance, { posture: 'sitting', spot: heldSpot({ spotId: 'sofa', activityId: 'sit', onLeave: () => { givenBack += 1; } }) });
	letGoOfSpot(stance);
	letGoOfSpot(stance);
	assert.deepEqual([stance.posture, stance.spot, givenBack], ['standing', null, 1]);
});

test('a saved resting posture takes its spot back with the ground to stand up onto', () => {
	const occupiedSpots = new Map([['sofa', [7]]]);
	const stance = restored(seated, occupiedSpots);
	assert.equal(isResting(stance), true);
	assert.deepEqual(stance.spot.approach, { x: 2, y: 0, z: 1 });
	assert.deepEqual(occupiedSpots.get('sofa'), [7, RESIDENT]);
	stance.spot.onLeave();
	assert.deepEqual(occupiedSpots.get('sofa'), [7]);
});

test('somebody saved standing or swimming starts on their feet', () => {
	assert.equal(restored({ ...seated, posture: 'standing' }).spot, null);
	assert.equal(restored({ posture: 'swimming' }).posture, 'standing');
	assert.equal(restored(null).posture, 'standing');
});

test('a resting body sits at the height of its spot, one body higher for each one beneath it', () => {
	const occupiedSpots = new Map([['sofa', [RESIDENT]]]);
	const stance = restored(seated, occupiedSpots);
	const group = new Group();
	const settle = () => settleOnSpot(stance, group, { postureHips: 0.3, occupiedSpots, residentId: RESIDENT });
	settle();
	assert.ok(Math.abs(group.position.y - 0.2) < 1e-6);
	assert.equal(stance.placement, null);
	occupiedSpots.set('sofa', [7, RESIDENT]);
	settle();
	assert.ok(Math.abs(stance.placement.toPosition.y - 0.5) < 1e-6);
});

test('deep water makes a resident swim, and shallower water than that lets them stand', () => {
	const stance = createStance();
	const waterOf = (depth) => checkWater(stance, { x: depth, y: 0, z: 0 }, { waterSurfaceAbove: () => depth }, false);
	waterOf(1);
	assert.equal(stance.isSwimming, false);
	waterOf(1.2);
	assert.deepEqual([stance.isSwimming, stance.posture], [true, 'swimming']);
	waterOf(1);
	assert.equal(stance.isSwimming, true);
	waterOf(0.5);
	assert.deepEqual([stance.isSwimming, stance.posture], [false, 'standing']);
});

test('a swimmer floats with the hips under the surface, and lies higher while moving', () => {
	const floating = { groundY: 0, waterSurface: 2, hipsHeight: 0.9 };
	assert.ok(Math.abs(swimHeight({ ...floating, isMoving: false }) - 0.55) < 1e-9);
	assert.ok(Math.abs(swimHeight({ ...floating, isMoving: true }) - 0.85) < 1e-9);
	assert.equal(swimHeight({ ...floating, waterSurface: null }), 0);
	assert.equal(swimHeight({ ...floating, waterSurface: 0.5 }), 0);
});

test('what the session keeps leaves out the height a swimmer floats at', () => {
	const stance = createStance();
	const group = new Group();
	group.position.set(1, 0.7, 2);
	stance.floatOffset = 0.5;
	const described = describeStance(stance, group);
	assert.ok(Math.abs(described.position.y - 0.2) < 1e-9);
	assert.deepEqual([described.spotId, described.exitPosition, described.posture], [null, null, 'standing']);
});

test('an unloaded body keeps the seat it rests on and gives back a spot it was standing at', () => {
	const occupiedSpots = new Map();
	leaveBody(restored(seated, occupiedSpots), 'unloaded');
	assert.deepEqual(occupiedSpots.get('sofa'), [RESIDENT]);

	const stance = createStance();
	let isGivenBack = false;
	let ending = null;
	Object.assign(stance, { spot: heldSpot({ spotId: 'bar', onLeave: () => { isGivenBack = true; } }), route: { resolve: (result) => { ending = result; } } });
	leaveBody(stance, 'unloaded');
	assert.equal(isGivenBack, true);
	assert.deepEqual(ending, { outcome: 'interrupted', reason: 'unloaded' });
});
