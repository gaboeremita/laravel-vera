import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floorBounds, floorForHeight, floorGroundHeight, labelledZones, minimapWindow, projectToMap, spreadLabels, spreadWideLabels } from '../../../resources/js/components/world/map/worldMapProjection.ts';
import { mapScale } from '../../../resources/js/components/world/navigation/floorMaps.ts';
import { fromPartial } from '../fromPartial.ts';
import type { RegionLayout } from '../../../resources/js/types/world.ts';

const layout = fromPartial<RegionLayout>({
	floors: [
		{ id: 'ground', name: 'Ground floor', minY: -2, maxY: 4 },
		{ id: 'upper', name: 'Upper floor', minY: 4, maxY: 8 },
	],
	zones: [
		{ id: 'studio', floorId: 'ground', outline: [[-10, 0], [0, 0], [0, 10], [-10, 10]], entry: { x: -5, y: 0, z: 1 } },
		{ id: 'pool', floorId: 'ground', outline: [[0, -10], [10, -10], [10, 0], [0, 0]], entry: { x: 5, y: -1.4, z: -5 } },
		{ id: 'terrace', floorId: 'ground', outline: [[10, -10], [12, -10], [12, 0], [10, 0]], entry: { x: 11, y: 0, z: -5 } },
		{ id: 'gallery', floorId: 'upper', outline: [[-10, 0], [10, 0], [10, 10], [-10, 10]], entry: { x: 0, y: 4, z: 5 } },
	],
});

test('floors are chosen by height range, including the boundary between floors', () => {
	assert.equal(floorForHeight(layout, 0)?.id, 'ground');
	assert.equal(floorForHeight(layout, 4)?.id, 'upper');
	assert.equal(floorForHeight(layout, 9), null);
	assert.equal(floorForHeight(fromPartial<RegionLayout>({ floors: [] }), 0), null);
});

test('floor bounds cover the zone outlines of that floor with padding', () => {
	assert.deepEqual(floorBounds(layout, 'upper'), { minX: -11.5, maxX: 11.5, minZ: -1.5, maxZ: 11.5 });
	assert.equal(floorBounds(fromPartial<RegionLayout>({ zones: [] }), null), null);
});

test('the ground height of a floor is the median entry height, ignoring a sunken pool', () => {
	assert.equal(floorGroundHeight(layout, 'ground'), 0);
	assert.equal(floorGroundHeight(fromPartial<RegionLayout>({ zones: [] }), null, 1.5), 1.5);
});

test('world points project onto the map with north up and east right', () => {
	const bounds = { minX: -10, maxX: 10, minZ: -5, maxZ: 5 };
	assert.deepEqual(projectToMap({ x: -10, z: -5 }, bounds, { width: 200, height: 100 }), { x: 0, y: 0 });
	assert.deepEqual(projectToMap({ x: 10, z: 5 }, bounds, { width: 200, height: 100 }), { x: 200, y: 100 });
	assert.deepEqual(projectToMap({ x: 0, z: 0 }, bounds, { width: 200, height: 100 }), { x: 100, y: 50 });
});

test('overlapping labels are pushed apart so each stays readable', () => {
	const spread = spreadLabels([{ id: 'a', x: 50, y: 50 }, { id: 'b', x: 52, y: 51 }, { id: 'c', x: 200, y: 50 }], 14);
	const [a, b, c] = ['a', 'b', 'c'].map((id) => spread.find((marker) => marker.id === id));
	assert.ok(a && b && c);
	assert.ok(Math.abs(a.labelY - b.labelY) >= 14);
	assert.equal(c.labelY, 50);
});

test('the map names every room and leaves out zones that hold rooms on the same floor', () => {
	const nested = fromPartial<RegionLayout>({
		zones: [
			{ id: 'orphanage', floorId: 'basement', parentId: null },
			{ id: 'mess', floorId: 'basement', parentId: 'orphanage' },
			{ id: 'radio-null', floorId: 'basement', parentId: 'orphanage' },
			{ id: 'yard', floorId: 'street', parentId: null },
			{ id: 'breach', floorId: 'roof', parentId: 'orphanage' },
		],
	});
	assert.deepEqual(labelledZones(nested, 'basement').map((zone) => zone.id), ['mess', 'radio-null']);
	assert.deepEqual(labelledZones(nested, 'street').map((zone) => zone.id), ['yard']);
	assert.deepEqual(labelledZones(nested, 'roof').map((zone) => zone.id), ['breach']);
});

test('wide labels side by side are pushed apart, and labels clear of each other stay put', () => {
	const [left, right, far] = spreadWideLabels([
		{ id: 'mess', x: 100, y: 50, width: 80 },
		{ id: 'idle-loop', x: 150, y: 50, width: 100 },
		{ id: 'tap', x: 400, y: 50, width: 60 },
	], 20);
	assert.ok(left && right && far);
	assert.deepEqual([left.labelX, left.labelY], [100, 50]);
	assert.deepEqual([right.labelX, right.labelY], [150, 70]);
	assert.deepEqual([far.labelX, far.labelY], [400, 50]);
});

test('the corner map shows 50 m around the user, kept inside the floor', () => {
	const district = { minX: -50, maxX: 46, minZ: -86, maxZ: 80 };
	assert.deepEqual(minimapWindow(district, { x: 0, z: 0 }), { minX: -25, maxX: 25, minZ: -25, maxZ: 25 });
	assert.deepEqual(minimapWindow(district, { x: 40, z: -84 }), { minX: -4, maxX: 46, minZ: -86, maxZ: -36 });
	assert.deepEqual(minimapWindow(district, null), { minX: -27, maxX: 23, minZ: -28, maxZ: 22 });
});

test('a floor narrower than the corner map is centred across it, and a small floor is shown whole', () => {
	assert.deepEqual(minimapWindow({ minX: 0, maxX: 20, minZ: 0, maxZ: 120 }, { x: 5, z: 100 }), { minX: -15, maxX: 35, minZ: 70, maxZ: 120 });
	const room = { minX: -6, maxX: 6, minZ: -4, maxZ: 4 };
	assert.equal(minimapWindow(room, { x: 1, z: 1 }), room);
});

test('floor maps keep 8 px per metre, 640 px on a small floor, within what the GPU can draw', () => {
	assert.equal(mapScale(144, 96, 16384), 8);
	assert.equal(mapScale(20, 10, 16384), 32);
	assert.equal(mapScale(4000, 100, 16384), 4.096);
});
