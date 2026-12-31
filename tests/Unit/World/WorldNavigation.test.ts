import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { WorldCollision } from '../../../resources/js/components/world/navigation/collisionCheck.ts';
import { buildNavigationGrid } from '../../../resources/js/components/world/navigation/worldNavigation.ts';
import type { TestContext } from 'node:test';
import type { Point } from '../../../resources/js/types/world.ts';

const BOUNDS = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };

function box(width: number, height: number, depth: number, x: number, y: number, z: number) {
	const mesh = new Mesh(new BoxGeometry(width, height, depth), new MeshBasicMaterial());
	mesh.position.set(x, y, z);
	return mesh;
}

function navigate(context: TestContext, objects: Object3D[], { withFloor = true, minY = -2, maxY = 3 } = {}) {
	const scene = new Group();
	if (withFloor) scene.add(box(20, 0.1, 20, 0, -0.05, 0));
	scene.add(...objects);
	scene.updateMatrixWorld(true);
	const world = new WorldCollision(scene);
	context.after(() => world.dispose());
	return buildNavigationGrid(world, { bounds: BOUNDS, minY, maxY });
}

/** Where along x a path crosses z = 0. */
function crossingOf(path: Point[]) {
	const index = path.findIndex((point, at) => Math.sign(point.z) !== Math.sign(path[at - 1]?.z ?? point.z));
	const [previous, crossing] = [path[index - 1], path[index]];
	assert.ok(previous && crossing);
	const t = previous.z / (previous.z - crossing.z);
	return previous.x + (crossing.x - previous.x) * t;
}

test('a route goes through a doorway instead of the wall', (context) => {
	const grid = navigate(context, [
		box(7, 3, 0.2, -4, 1.5, 0),
		box(7, 3, 0.2, 4, 1.5, 0),
	]);
	const path = grid.findPath({ x: 3, y: 0, z: 4 }, { x: 3, y: 0, z: -4 });
	assert.ok(path);
	const crossingX = crossingOf(path);
	assert.ok(Math.abs(crossingX) < 0.5, `crossed the wall at x=${crossingX}`);
});

test('a staircase of 0.2 m steps is climbed and descended', (context) => {
	const steps = Array.from({ length: 5 }, (_, index) => box(3, 0.2 * (index + 1), 0.4, 0, 0.1 * (index + 1), 2 - index * 0.4));
	const landing = box(3, 1, 3.2, 0, 0.5, -1.4);
	const grid = navigate(context, [...steps, landing]);
	const up = grid.findPath({ x: 0, y: 0, z: 5 }, { x: 0, y: 1, z: -2 });
	assert.ok(up);
	assert.ok(Math.abs((up.at(-1)?.y ?? NaN) - 1) < 0.05);
	const down = grid.findPath({ x: 0, y: 1, z: -2 }, { x: 0, y: 0, z: 5 });
	assert.ok(down);
	assert.ok(Math.abs((down.at(-1)?.y ?? NaN)) < 0.05);
});

test('a 1.4 m drop is never taken', (context) => {
	const platform = box(4, 1.4, 4, 0, 0.7, 0);
	const grid = navigate(context, [platform]);
	assert.equal(grid.findPath({ x: 0, y: 1.4, z: 0 }, { x: 0, y: 0, z: 6 }), null);
});

test('a passable water surface is not walkable but the pool floor beneath it is', (context) => {
	const deckNorth = box(20, 1.4, 6, 0, -0.7, 5);
	const deckSouth = box(20, 1.4, 6, 0, -0.7, -5);
	const poolFloor = box(20, 0.1, 20, 0, -1.45, 0);
	const surface = new Mesh(new PlaneGeometry(20, 4).rotateX(-Math.PI / 2), new MeshBasicMaterial());
	surface.position.set(0, -0.05, 0);
	surface.userData.passable = true;
	const grid = navigate(context, [deckNorth, deckSouth, poolFloor, surface], { withFloor: false });
	const node = grid.nearestPoint({ x: 0, y: -1.4, z: 0 });
	assert.ok(node);
	assert.ok(Math.abs(node.y + 1.4) < 0.05);
	assert.equal(grid.findPath({ x: 0, y: 0, z: 4 }, { x: 0, y: -1.4, z: 0 }), null);
});

test('an enclosed target is unreachable', (context) => {
	const walls = [
		box(3, 3, 0.2, 5, 1.5, 3.5),
		box(3, 3, 0.2, 5, 1.5, 6.5),
		box(0.2, 3, 3, 3.5, 1.5, 5),
		box(0.2, 3, 3, 6.5, 1.5, 5),
	];
	const grid = navigate(context, walls);
	assert.equal(grid.findPath({ x: -5, y: 0, z: -5 }, { x: 5, y: 0, z: 5 }), null);
});

test('an open route is smoothed to a straight line', (context) => {
	const grid = navigate(context, []);
	const path = grid.findPath({ x: -5, y: 0, z: -5 }, { x: 5, y: 0, z: 4 });
	assert.ok(path);
	assert.equal(path.length, 2);
});

test('a seat is approached from the floor beside it', (context) => {
	const bed = box(2, 0.6, 2.2, 0, 0.3, 0);
	const grid = navigate(context, [bed]);
	const seat = { x: 0, y: 0.7, z: 0.8 };
	assert.equal(grid.findPath({ x: 0, y: 0, z: 6 }, seat), null);
	const path = grid.findPathNear({ x: 0, y: 0, z: 6 }, seat);
	assert.ok(path);
	const end = path.at(-1);
	assert.ok(end);
	assert.ok(Math.abs(end.y) < 0.05, `ended at height ${end.y}`);
	assert.ok(Math.hypot(end.x - seat.x, end.z - seat.z) <= 1.2);
});

test('a seat with no floor nearby has no approach', (context) => {
	const walls = [
		box(3, 3, 0.2, 5, 1.5, 3.5),
		box(3, 3, 0.2, 5, 1.5, 6.5),
		box(0.2, 3, 3, 3.5, 1.5, 5),
		box(0.2, 3, 3, 6.5, 1.5, 5),
	];
	const grid = navigate(context, walls);
	assert.equal(grid.findPathNear({ x: -5, y: 0, z: -5 }, { x: 5, y: 0.5, z: 5 }, 0.8), null);
});

test('steps into a pit are taken through their middle, away from the drop beside them', (context) => {
	const pitFloor = box(20, 0.1, 20, 0, -0.65, 0);
	const deck = box(20, 0.6, 8.2, 0, -0.3, 3.9);
	const upperStep = box(2, 0.4, 0.4, 0, -0.4, -0.4);
	const lowerStep = box(2, 0.2, 0.4, 0, -0.5, -0.8);
	const grid = navigate(context, [pitFloor, deck, upperStep, lowerStep], { withFloor: false });
	const path = grid.findPath({ x: 4, y: 0, z: 3 }, { x: 4, y: -0.6, z: -4 });
	assert.ok(path);
	const onSteps = path.filter((point) => point.z < -0.2 && point.z > -1.0);
	assert.ok(onSteps.length > 0);
	for (const point of onSteps) assert.ok(Math.abs(point.x) <= 0.5, `stepped down at x=${point.x}`);
});

test('a step a resident failed to make is avoided on the next plan', (context) => {
	const grid = navigate(context, []);
	const direct = grid.findPath({ x: 0, y: 0, z: 2 }, { x: 0, y: 0, z: -2 });
	assert.equal(direct?.length, 2);
	grid.blockStep({ x: 0, y: 0, z: 0 }, { x: 0, z: -1 });
	const detour = grid.findPath({ x: 0, y: 0, z: 2 }, { x: 0, y: 0, z: -2 });
	assert.ok(detour);
	assert.ok(detour.length > 2);
});

test('a route through a wide doorway keeps to its middle', (context) => {
	const grid = navigate(context, [
		box(6.8, 3, 0.2, -4.6, 1.5, 0),
		box(6.8, 3, 0.2, 4.6, 1.5, 0),
	]);
	const path = grid.findPath({ x: -3, y: 0, z: 4 }, { x: -3, y: 0, z: -4 });
	assert.ok(path);
	const crossingX = crossingOf(path);
	assert.ok(crossingX >= -0.8, `crossed the doorway at x=${crossingX}, next to its frame at x=-1.2`);
});

test('someone stranded on a platform with no way down steps off onto the floor beside it', (context) => {
	const platform = box(1, 0.5, 1, 0, 0.25, 0);
	const grid = navigate(context, [platform]);
	const stranded = { x: 0, y: 0.5, z: 0 };
	assert.equal(grid.findPath(stranded, { x: 0, y: 0, z: 6 }), null);
	assert.equal(grid.isStranded(stranded), true);
	assert.equal(grid.isStranded({ x: 0, y: 0, z: 4 }), false);

	const standing = grid.standingPointNear(stranded);
	assert.ok(standing);
	assert.ok(Math.abs(standing.y) < 0.05, `stood at height ${standing.y}`);
	assert.ok(Math.hypot(standing.x, standing.z) <= 1.5);
	assert.ok(grid.findPath(standing, { x: 0, y: 0, z: 6 }));
});

test('standing up where a seat\'s base fills the ground moves to open floor beside it', (context) => {
	const base = box(1, 0.6, 1, 0, 0.3, 0);
	const grid = navigate(context, [base]);
	const belowSeat = { x: 0, y: 0, z: 0.2 };

	const standing = grid.standingPointNear(belowSeat);
	assert.ok(standing);
	assert.ok(Math.abs(standing.y) < 0.05);
	assert.ok(Math.abs(standing.x) >= 0.7 || Math.abs(standing.z) >= 0.7, `stood at ${standing.x}, ${standing.z}`);
});

test('no standing point is found where nothing within reach leads anywhere', (context) => {
	const grid = navigate(context, [box(1, 0.5, 1, 0, 0.25, 0)], { withFloor: false });
	assert.equal(grid.standingPointNear({ x: 0, y: 0.5, z: 0 }), null);
});

test('the ground floor stays walkable under four floors stacked above it', (context) => {
	const slabs = [3, 6, 9, 12].map((y) => box(12, 0.1, 12, 0, y - 0.05, 0));
	const grid = navigate(context, slabs, { maxY: 13 });
	const ground = grid.findPath({ x: -4, y: 0, z: -4 }, { x: 4, y: 0, z: 4 });
	assert.ok(ground);
	assert.ok(ground.every((point) => Math.abs(point.y) < 0.05));
	for (const y of [3, 6, 9, 12]) {
		const node = grid['nearestNode']({ x: 0, y, z: 0 });
		assert.notEqual(node, -1);
		assert.ok(Math.abs(grid.nodePosition(node).y - y) < 0.05, `no floor found at ${y}`);
	}
});

test('a body pressed into the wall of a sealed room is freed back to where it stood, outside', (context) => {
	const room = [
		box(0.3, 3, 4.6, 1, 1.5, 0),
		box(0.3, 3, 4.6, 5, 1.5, 0),
		box(4.3, 3, 0.3, 3, 1.5, -2.15),
		box(4.3, 3, 0.3, 3, 1.5, 2.15),
		box(4.3, 0.2, 4.6, 3, 3.1, 0),
	];
	const grid = navigate(context, room);
	const lastClear = new Vector3(0.3, 0, 0);
	const free = grid.collisionWorld.freeBodyPosition(new Vector3(1.25, 0, 0), grid, lastClear);
	assert.ok(free);
	assert.ok(free.x < 0.85, `freed at x=${free.x}, inside the room`);
});
