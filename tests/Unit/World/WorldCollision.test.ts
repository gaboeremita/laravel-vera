import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WorldCollision } from '../../../resources/js/components/world/navigation/collisionCheck.ts';
import { fromPartial } from '../fromPartial.ts';
import type { TestContext } from 'node:test';
import type { Point } from '../../../resources/js/types/world.ts';
import type { NavigationGrid } from '../../../resources/js/components/world/navigation/worldNavigation.ts';

function createWorld(context: TestContext, ...objects: Object3D[]) {
	return createWorldWith(context, {}, ...objects);
}

function createWorldWith(context: TestContext, options: ConstructorParameters<typeof WorldCollision>[1], ...objects: Object3D[]) {
	const scene = new Group();
	const floor = new Mesh(new BoxGeometry(20, 0.1, 20), new MeshBasicMaterial());
	floor.position.y = -0.05;
	scene.add(floor, ...objects);
	const world = new WorldCollision(scene, options);
	context.after(() => {
		world.dispose();
		scene.traverse((node) => {
			const mesh = node as Mesh;
			if (!mesh.isMesh) return;
			mesh.geometry.dispose();
			for (const material of [mesh.material].flat()) material.dispose();
		});
	});
	return world;
}

function wall() {
	const mesh = new Mesh(new PlaneGeometry(10, 3), new MeshBasicMaterial());
	mesh.name = 'WallLargeB';
	mesh.position.y = 1.5;
	return mesh;
}

for (const startZ of [-2, 2]) {
	test(`an ordinary one-sided wall blocks movement from z=${startZ}`, (context) => {
		const world = createWorld(context, wall());
		const position = new Vector3(0, 0, startZ);
		world.move(position, 0, -2 * startZ);
		assert.ok(Math.sign(position.z) === Math.sign(startZ));
		assert.ok(Math.abs(position.z) >= 0.25);
		assert.ok(Math.abs(position.z) < 0.4);
		assert.ok(Math.abs(position.y) < 0.001);
	});
}

test('named invisible proxies supplement ordinary visible geometry', (context) => {
	const proxy = new Group();
	proxy.name = 'Collision';
	proxy.visible = false;
	const proxyWall = wall();
	proxyWall.position.z = 3;
	proxy.add(proxyWall);
	const world = createWorld(context, wall(), proxy);
	const towardWall = new Vector3(0, 0, 1);
	const towardProxy = new Vector3(0, 0, 2);
	world.move(towardWall, 0, -2);
	world.move(towardProxy, 0, 2);
	assert.ok(towardWall.z >= 0.25);
	assert.ok(towardProxy.z <= 2.75);
	assert.equal(proxyWall.visible, false);
});

test('meshes flagged passable do not block movement', (context) => {
	const passableWall = wall();
	passableWall.userData.passable = true;
	const world = createWorld(context, passableWall);
	const position = new Vector3(0, 0, 2);
	world.move(position, 0, -4);
	assert.ok(Math.abs(position.z + 2) < 0.001);
});

test('a passable water surface is waded through down to the basin floor', (context) => {
	const deck = new Mesh(new BoxGeometry(20, 0.2, 10), new MeshBasicMaterial());
	deck.position.set(0, 0.1, 5);
	const surface = new Mesh(new PlaneGeometry(20, 10).rotateX(-Math.PI / 2), new MeshBasicMaterial());
	surface.position.set(0, 0.15, -5);
	const water = new Group();
	water.userData.passable = true;
	water.add(surface);
	const world = createWorld(context, deck, water);
	const position = new Vector3(0, 0.2, 2);
	world.move(position, 0, -4);
	assert.ok(Math.abs(position.z + 2) < 0.001);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('a doorway in one mesh stays open while its jamb blocks the body width', (context) => {
	const parts = [
		new BoxGeometry(2.4, 3, 0.2).translate(-1.8, 1.5, 0),
		new BoxGeometry(2.4, 3, 0.2).translate(1.8, 1.5, 0),
		new BoxGeometry(1.2, 0.8, 0.2).translate(0, 2.6, 0),
	];
	const doorway = new Mesh(mergeGeometries(parts), new MeshBasicMaterial());
	parts.forEach((geometry) => geometry.dispose());
	const world = createWorld(context, doorway);
	const centered = new Vector3(0, 0, 2);
	const clippingJamb = new Vector3(0.5, 0, 2);
	world.move(centered, 0, -4);
	world.move(clippingJamb, 0, -4);
	assert.ok(Math.abs(centered.z + 2) < 0.001);
	assert.ok(clippingJamb.z >= 0.35);
});

test('diagonal input slides along a wall without crossing it', (context) => {
	const world = createWorld(context, wall());
	const position = new Vector3(0, 0, 0.3);
	world.move(position, 2, -2);
	assert.ok(position.x > 1.9);
	assert.ok(position.z >= 0.25);
});

test('tabletops cannot be selected as a new floor through furniture', (context) => {
	const tabletop = new Mesh(new BoxGeometry(2, 0.15, 1), new MeshBasicMaterial());
	tabletop.position.y = 0.9;
	const world = createWorld(context, tabletop);
	const position = new Vector3(0, 0, 2);
	world.move(position, 0, -4);
	assert.ok(position.z >= 0.75);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('short thresholds can be crossed and stepped down from', (context) => {
	const step = new Mesh(new BoxGeometry(2, 0.2, 1), new MeshBasicMaterial());
	step.position.y = 0.1;
	const world = createWorld(context, step);
	const position = new Vector3(0, 0, 2);
	world.move(position, 0, -2);
	assert.ok(Math.abs(position.y - 0.2) < 0.001);
	world.move(position, 0, -2);
	assert.ok(Math.abs(position.z + 2) < 0.001);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('the player follows a ramp in both directions', (context) => {
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute([
		-1, 0, -2, 1, 1, -2, 1, 1, 2,
		-1, 0, -2, 1, 1, 2, -1, 0, 2,
	], 3));
	const world = createWorld(context, new Mesh(geometry, new MeshBasicMaterial()));
	const position = new Vector3(-1.5, 0, 0);
	world.move(position, 2.3, 0);
	assert.ok(Math.abs(position.x - 0.8) < 0.001);
	assert.ok(Math.abs(position.y - 0.9) < 0.001);
	world.move(position, -2.3, 0);
	assert.ok(Math.abs(position.x + 1.5) < 0.001);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('world and instance transforms are included in collisions', (context) => {
	const instances = new InstancedMesh(new PlaneGeometry(2, 3), new MeshBasicMaterial(), 2);
	instances.setMatrixAt(0, new Matrix4().makeTranslation(-3, 1.5, 0));
	instances.setMatrixAt(1, new Matrix4().makeTranslation(3, 1.5, 0));
	const parent = new Group();
	parent.position.z = -1;
	parent.scale.x = -1;
	parent.add(instances);
	const world = createWorld(context, parent);
	for (const x of [-3, 3]) {
		const position = new Vector3(x, 0, 1);
		world.move(position, 0, -4);
		assert.ok(position.z >= -0.75);
		assert.ok(position.z < -0.6);
	}
});

test('a blocked spawn is moved to a nearby clear floor', (context) => {
	const world = createWorld(context, wall());
	const position = world.findSpawn(new Vector3(0, 0, 0));
	assert.ok(position);
	assert.ok(Math.abs(position.z) > 0.25);
	assert.equal(world.isBodyBlocked(position), false);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('a saved foot position on the floor is restored onto that floor, above any surface below it', (context) => {
	const lowerDeck = new Mesh(new BoxGeometry(20, 0.1, 20), new MeshBasicMaterial());
	lowerDeck.position.y = -5.05;
	const world = createWorld(context, lowerDeck);
	const fallback = new Vector3(0, 0, 0);
	const position = world.restorePlayerPosition({ x: 2, y: 0, z: 2 }, fallback);
	assert.ok(Math.abs(position.x - 2) < 0.001);
	assert.ok(Math.abs(position.y) < 0.001);
	assert.ok(Math.abs(position.z - 2) < 0.001);
});

test('a saved eye-level position is restored to its original floor position', (context) => {
	const world = createWorld(context);
	const fallback = new Vector3(0, 0, 0);
	const position = world.restorePlayerPosition({ x: 2, y: 1.6, z: 2 }, fallback);
	assert.ok(Math.abs(position.x - 2) < 0.001);
	assert.ok(Math.abs(position.y) < 0.001);
	assert.ok(Math.abs(position.z - 2) < 0.001);
});

test('a saved position inside a wall is restored to nearby safe ground', (context) => {
	const world = createWorld(context, wall());
	const fallback = new Vector3(4, 0, 4);
	const position = world.restorePlayerPosition({ x: 0, y: 1.6, z: 0 }, fallback);
	assert.ok(Math.abs(position.z) > 0.25);
	assert.equal(world.isBodyBlocked(position), false);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('an invalid saved position falls back to the environment spawn', (context) => {
	const world = createWorld(context);
	const fallback = new Vector3(3, 0, 3);
	for (const savedPosition of ['{ "x": "3", "y": 1.6, "z": 3 }', '{ "x": 3, "y": null, "z": 3 }', '{ "x": 3, "y": 1.6 }']) {
		const position = world.restorePlayerPosition(JSON.parse(savedPosition) as Partial<Point>, fallback);
		assert.deepEqual(position.toArray(), fallback.toArray());
		assert.notEqual(position, fallback);
	}
});

test('a room does not need a ceiling to provide a valid floor spawn', (context) => {
	const world = createWorld(context);
	const position = world.findSpawn(new Vector3(0, 0, 0));
	assert.ok(position);
	assert.ok(Math.abs(position.y) < 0.001);
});

test('an empty environment fails explicitly', () => {
	assert.throws(() => new WorldCollision(new Group()), /no geometry for collision/);
});

function platform(width: number, height: number, depth: number, x = 0, z = 0) {
	const mesh = new Mesh(new BoxGeometry(width, height, depth), new MeshBasicMaterial());
	mesh.position.set(x, height / 2, z);
	return mesh;
}

function jump(world: WorldCollision, position: Vector3, velocity: Point, seconds = 1.5) {
	const state = { ...velocity };
	for (let elapsed = 0; elapsed < seconds; elapsed += 0.02) {
		state.y -= 20 * 0.02;
		if (world.airStep(position, state, 0.02).landed) return true;
	}
	return false;
}

test('walking off a ledge is blocked unless falling is allowed', (context) => {
	const world = createWorld(context, platform(4, 1, 4));
	const blocked = new Vector3(0, 1, 0);
	assert.equal(world.move(blocked, 0, 4), 'grounded');
	assert.ok(blocked.z < 2.1);
	const falling = new Vector3(0, 1, 0);
	assert.equal(world.move(falling, 0, 4, { canFall: true }), 'falling');
	assert.ok(falling.z > 2);
	assert.ok(Math.abs(falling.y - 1) < 0.001);
});

test('drops higher than the fall limit stay blocked', (context) => {
	const world = createWorld(context, platform(4, 3, 4));
	const position = new Vector3(0, 3, 0);
	assert.equal(world.move(position, 0, 4, { canFall: true }), 'grounded');
	assert.ok(position.z < 2.1);
});

// A lone table would be the tallest thing in the scene, with its top on the
// octree's outer bound, where ray queries miss it; real rooms have walls above.
function pillar() {
	return platform(0.5, 3, 0.5, 8, 8);
}

test('a jump lands on top of a table', (context) => {
	const world = createWorld(context, platform(2, 0.8, 1, 0, 0), pillar());
	const position = new Vector3(0, 0, 1.2);
	assert.ok(jump(world, position, { x: 0, y: Math.sqrt(2 * 20 * 1.1), z: -2 }));
	assert.ok(Math.abs(position.y - 0.8) < 0.001);
	assert.ok(Math.abs(position.z) < 0.5);
});

test('a falling body lands on the floor below', (context) => {
	const world = createWorld(context);
	const position = new Vector3(0, 1.5, 0);
	assert.ok(jump(world, position, { x: 0, y: 0, z: 0 }));
	assert.ok(Math.abs(position.y) < 0.001);
});

test('a jump bumps its head on a low ceiling', (context) => {
	const ceiling = new Mesh(new BoxGeometry(4, 0.1, 4), new MeshBasicMaterial());
	ceiling.position.y = 2.2;
	const world = createWorld(context, ceiling);
	const position = new Vector3(0, 0, 0);
	const velocity = { x: 0, y: Math.sqrt(2 * 20 * 1.1), z: 0 };
	let highest = 0;
	for (let step = 0; step < 40; step++) {
		velocity.y -= 20 * 0.02;
		world.airStep(position, velocity, 0.02);
		highest = Math.max(highest, position.y);
	}
	assert.ok(highest < 0.5);
});

test('a jump never carries the body past the edge of the ground', (context) => {
	const world = createWorld(context);
	const position = new Vector3(0, 0, 9.5);
	jump(world, position, { x: 0, y: Math.sqrt(2 * 20 * 1.1), z: 6 });
	assert.ok(position.z <= 10.3);
	assert.ok(Math.abs(position.y) < 0.001);
});

function slab(width: number, depth: number) {
	const mesh = new Mesh(new BoxGeometry(width, 3, depth), new MeshBasicMaterial());
	mesh.position.y = 1.5;
	return mesh;
}

test('a body standing clear of geometry needs no freeing', (context) => {
	const world = createWorld(context, slab(10, 1));
	assert.equal(world.freeBodyPosition(new Vector3(0, 0, 3)), null);
});

test('a body stuck inside a wall is moved to the nearest open floor', (context) => {
	const world = createWorld(context, slab(10, 1));
	const stuck = new Vector3(0, 0, 0.1);
	const free = world.freeBodyPosition(stuck);
	assert.ok(free);
	assert.equal(world.isBodyBlocked(free), false);
	assert.ok(Math.abs(free.z) >= 0.75);
	assert.ok(Math.hypot(free.x - stuck.x, free.z - stuck.z) < 2);
	assert.ok(Math.abs(free.y) < 0.001);
});

test('a stuck body prefers the nearest walkable navigation point', (context) => {
	const world = createWorld(context, slab(10, 1));
	const walkable = { x: 1, y: 0, z: -2 };
	const free = world.freeBodyPosition(new Vector3(0, 0, 0.1), fromPartial<NavigationGrid>({ nearestPoint: () => walkable }));
	assert.equal(free, walkable);
});

test('a navigation point the body cannot walk to from where it last stood clear is passed over for that spot', (context) => {
	const world = createWorld(context, slab(10, 1));
	const lastClear = new Vector3(2, 0, -2);
	const free = world.freeBodyPosition(new Vector3(0, 0, 0.1), fromPartial<NavigationGrid>({ nearestPoint: () => ({ x: 1, y: 0, z: 2 }), findPath: () => null }), lastClear);
	assert.deepEqual([free?.x, free?.y, free?.z], lastClear.toArray());
	assert.notEqual(free, lastClear);
});

test('a navigation point walkable from where the body last stood clear is taken', (context) => {
	const world = createWorld(context, slab(10, 1));
	const walkable = { x: 1, y: 0, z: -2 };
	const free = world.freeBodyPosition(new Vector3(0, 0, 0.1), fromPartial<NavigationGrid>({ nearestPoint: () => walkable, findPath: () => [walkable] }), new Vector3(2, 0, -2));
	assert.equal(free, walkable);
});

test('a navigation point that is itself blocked falls back to open floor', (context) => {
	const world = createWorld(context, slab(10, 1));
	const free = world.freeBodyPosition(new Vector3(0, 0, 0.1), fromPartial<NavigationGrid>({ nearestPoint: () => ({ x: 0, y: 0, z: 0 }) }));
	assert.ok(free);
	assert.equal(world.isBodyBlocked(free), false);
});

test('a body stuck at the edge of the world is freed inside its bounds', (context) => {
	const edgeWall = slab(20, 1);
	edgeWall.position.z = 9.5;
	const world = createWorld(context, edgeWall);
	const free = world.freeBodyPosition(new Vector3(0, 0, 9.6));
	assert.ok(free);
	assert.ok(world.bounds.containsPoint(new Vector3(free.x, free.y, free.z)));
	assert.ok(free.z <= 8.75);
	assert.equal(world.isBodyBlocked(free), false);
});

function pallet() {
	const mesh = new Mesh(new BoxGeometry(1.1, 0.3, 0.9), new MeshBasicMaterial());
	mesh.position.set(0, 0.15, 0.7);
	return mesh;
}

test('a seat-height point in front of a raised seat drops to the floor', (context) => {
	const world = createWorld(context, pallet());
	const ground = world.groundBelow({ x: 0, y: 0.72, z: -0.1 });
	assert.ok(Math.abs(ground.y) < 0.001);
	assert.equal(ground.x, 0);
	assert.equal(ground.z, -0.1);
});

test('a point above a raised surface drops onto that surface', (context) => {
	const world = createWorld(context, pallet());
	assert.ok(Math.abs(world.groundBelow({ x: 0, y: 0.72, z: 0.7 }).y - 0.3) < 0.001);
});

test('a point with no ground within reach below stays where it is', (context) => {
	const world = createWorld(context);
	const point = { x: 50, y: 1, z: 50 };
	assert.equal(world.groundBelow(point), point);
});

const BLOCKING = { blockingObjectIds: ['orphanage-door'] };

function door({ invisible = false } = {}) {
	const marker = new Group();
	marker.userData.vera = { type: 'object', id: 'orphanage-door' };
	const panel = wall();
	if (invisible) {
		const proxy = new Group();
		proxy.name = 'Collision';
		proxy.add(panel);
		marker.add(proxy);
	} else {
		marker.add(panel);
	}
	return marker;
}

test('a blocking object blocks the player and names itself, until it is passable', (context) => {
	const world = createWorldWith(context, BLOCKING, door({ invisible: true }));
	const player = new Vector3(0, 0, 2);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z >= 0.25);
	assert.equal(world.blockedBy, 'orphanage-door');

	world.setPassableObjects(['orphanage-door']);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z < -1.5);
	assert.equal(world.blockedBy, null);
});

test('residents walk through a blocking object, which stays out of the shared geometry', (context) => {
	const world = createWorldWith(context, BLOCKING, door());
	const resident = new Vector3(0, 0, 2);
	world.move(resident, 0, -4);
	assert.ok(resident.z < -1.5);
	assert.equal(world.isBodyBlocked(new Vector3(0, 0, 0)), false);
	assert.equal(world.isBodyBlocked(new Vector3(0, 0, 0), undefined, undefined, true), true);
});

test('a jump does not carry the player through a blocking object', (context) => {
	const world = createWorldWith(context, BLOCKING, door());
	const player = new Vector3(0, 0, 1);
	const velocity = { x: 0, y: 3, z: -6 };
	for (let frame = 0; frame < 30; frame++) {
		if (world.airStep(player, velocity, 1 / 30, true).landed) break;
		velocity.y -= 9.8 / 30;
	}
	assert.ok(player.z >= 0.25);
});

test('an object nobody set to block collides like any other geometry', (context) => {
	const world = createWorld(context, door());
	const resident = new Vector3(0, 0, 2);
	world.move(resident, 0, -4);
	assert.ok(resident.z >= 0.25);
	assert.equal(world['blockers'].size, 0);
});

function doorway() {
	const left = new Mesh(new BoxGeometry(4, 3, 0.3), new MeshBasicMaterial());
	left.position.set(-2.45, 1.5, 0);
	const right = new Mesh(new BoxGeometry(4, 3, 0.3), new MeshBasicMaterial());
	right.position.set(2.45, 1.5, 0);
	return [left, right];
}

function emptyMarker(x = 0, z = 0) {
	const marker = new Group();
	marker.userData.vera = { type: 'object', id: 'orphanage-door' };
	marker.position.set(x, 0, z);
	return marker;
}

test('a blocking object with no meshes seals the doorway its marker stands in', (context) => {
	const world = createWorldWith(context, BLOCKING, ...doorway(), emptyMarker());
	const player = new Vector3(0, 0, 2);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z >= 0.25);
	assert.equal(world.blockedBy, 'orphanage-door');

	const resident = new Vector3(0, 0, 2);
	world.move(resident, 0, -4);
	assert.ok(resident.z < -1.5);

	world.setPassableObjects(['orphanage-door']);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z < -1.5);
});

test('a blocking object with no meshes and no walls around it blocks nothing', (context) => {
	const world = createWorldWith(context, BLOCKING, emptyMarker());
	assert.equal(world['blockers'].size, 0);
	const player = new Vector3(0, 0, 2);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z < -1.5);
});

test('a blocking object with no meshes seals a gap in a thin fence it stands just off', (context) => {
	const left = wall();
	left.position.x = -5.9;
	const right = wall();
	right.position.x = 5.9;
	const world = createWorldWith(context, BLOCKING, left, right, emptyMarker(0, 0.1));
	const player = new Vector3(0, 0, 2);
	world.move(player, 0, -4, { withBlockers: true });
	assert.ok(player.z >= 0.25);
	assert.equal(world.blockedBy, 'orphanage-door');
});

test('a low-detail version collides with nothing', (context) => {
	const crude = wall();
	crude.userData.lowDetail = true;
	const world = createWorld(context, crude);
	const position = new Vector3(0, 0, 2);
	world.move(position, 0, -4);
	assert.ok(position.z < 0);
});
