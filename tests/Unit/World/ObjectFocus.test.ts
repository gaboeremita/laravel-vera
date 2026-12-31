import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anchorPoint, isCompact, objectsWithin, pickFocus, reachPoints, spotAvailability } from '../../../resources/js/components/world/navigation/objectFocus.ts';
import { fromPartial } from '../fromPartial.ts';
import type { OccupiedSpots, RegionLayout, Spot, WorldObject } from '../../../resources/js/types/world.ts';

const spot = (id: string, x: number, z: number, activityId = 'sit') => fromPartial<Spot>({ id, position: { x, y: 0.5, z }, approach: { x, y: 0.5, z: z + 0.6 }, facing: 0, activities: [{ id: activityId, name: 'Sit down', posture: 'sitting' }] });

const keyboards = fromPartial<WorldObject>({ id: 'keyboards', position: { x: 0, y: 0, z: 0 }, spots: [] });
const bench = fromPartial<WorldObject>({ id: 'bench', position: { x: 10, y: 0, z: 0 }, spots: [spot('bench-1', 8.5, 0), spot('bench-2', 10, 0), spot('bench-3', 11.5, 0)] });
const layout = fromPartial<RegionLayout>({
	floors: [
		{ id: 'ground', minY: -2, maxY: 4 },
		{ id: 'upper', minY: 4, maxY: 8 },
	],
	objects: [
		keyboards,
		{ id: 'keytars', position: { x: 1.5, y: 0, z: 0 }, spots: [] },
		bench,
		{ id: 'telescope', position: { x: 0, y: 5, z: 0 }, spots: [] },
	],
});

test('reach points are the object and each of its spots approach points', () => {
	assert.equal(reachPoints(bench).length, 4);
});

test('nothing is in focus beyond reach', () => {
	assert.equal(pickFocus({ layout, foot: { x: 0, z: 5 }, forward: { x: 0, z: -1 }, floorId: 'ground' }), null);
});

test('objects on another floor never gain focus', () => {
	const focused = pickFocus({ layout, foot: { x: 0, z: 1 }, forward: { x: 0, z: -1 }, floorId: 'upper' });
	assert.equal(focused?.id, 'telescope');
	assert.notEqual(pickFocus({ layout, foot: { x: 0, z: 1 }, forward: { x: 0, z: -1 }, floorId: 'ground' })?.id, 'telescope');
});

test('the object looked at wins over a nearer one', () => {
	const focused = pickFocus({ layout, foot: { x: 0.2, z: 1 }, forward: { x: 1.3, z: -1 }, floorId: 'ground' });
	assert.equal(focused?.id, 'keytars');
});

test('the nearest object wins when none is looked at', () => {
	const focused = pickFocus({ layout, foot: { x: 0.2, z: 1 }, forward: { x: 0, z: 1 }, floorId: 'ground' });
	assert.equal(focused?.id, 'keyboards');
});

test('a wide object is reachable from beside its far spot', () => {
	const focused = pickFocus({ layout, foot: { x: 12.5, z: 1.5 }, forward: { x: 0, z: -1 }, floorId: 'ground' });
	assert.equal(focused?.id, 'bench');
});

test('objectsWithin lists same-floor objects inside the radius', () => {
	assert.deepEqual(objectsWithin(layout, { x: 0, z: 0 }, 'ground', 6), ['keyboards', 'keytars']);
});

test('availability counts free spots and names the holders', () => {
	const occupied: OccupiedSpots = new Map([['bench-1', [7]], ['bench-3', ['user']]]);
	assert.deepEqual(spotAvailability(bench, 'sit', occupied, new Map([[7, 'Vera']])), { free: 1, total: 3, takenBy: ['Vera', 'YOU'] });
	assert.deepEqual(spotAvailability(bench, 'sit', new Map(), new Map()), { free: 3, total: 3, takenBy: [] });
});

test('a shared spot stays free until every place in it is taken', () => {
	const bed = fromPartial<WorldObject>({ spots: [{ id: 'bed-left', capacity: 2, activities: [{ id: 'lie-down' }] }] });
	const names = new Map([[7, 'Vera']]);
	assert.deepEqual(spotAvailability(bed, 'lie-down', new Map([['bed-left', [7]]]), names), { free: 1, total: 1, takenBy: ['Vera'] });
	assert.deepEqual(spotAvailability(bed, 'lie-down', new Map([['bed-left', [7, 'user']]]), names), { free: 0, total: 1, takenBy: ['Vera', 'YOU'] });
});

const splitBenches = fromPartial<WorldObject>({ id: 'atrium-benches', position: { x: 0, y: 0, z: 1 }, spots: [spot('west', -8.55, 1), spot('east', 8.55, 1)] });

test('the label anchors over the spot nearest the user', () => {
	assert.equal(anchorPoint(splitBenches, { x: 7, z: 2 }).x, 8.55);
	assert.equal(anchorPoint(splitBenches, { x: -7, z: 2 }).x, -8.55);
});

test('an object without spots anchors at its own position', () => {
	assert.deepEqual(anchorPoint(keyboards, { x: 3, z: 3 }), { x: 0, y: 0, z: 0 });
});

test('an object is compact when all its spots sit close to its marker', () => {
	assert.equal(isCompact(splitBenches), false);
	assert.equal(isCompact(fromPartial({ position: { x: 10, y: 0, z: 0 }, spots: [spot('a', 9.5, 0), spot('b', 10.5, 0)] })), true);
	assert.equal(isCompact(keyboards), true);
});

test('a split object counts as nearby from beside one of its seats', () => {
	assert.deepEqual(objectsWithin(fromPartial<RegionLayout>({ objects: [splitBenches] }), { x: 8, z: 3 }, null, 6), ['atrium-benches']);
});
