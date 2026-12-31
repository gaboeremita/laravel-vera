import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { createStuckCheck } from '../../../resources/js/components/world/navigation/stuckCheck.ts';
import { fromPartial } from '../fromPartial.ts';
import type { Point } from '../../../resources/js/types/world.ts';
import type { WorldCollision } from '../../../resources/js/components/world/navigation/collisionCheck.ts';
import type { NavigationGrid } from '../../../resources/js/components/world/navigation/worldNavigation.ts';

interface FreeCall {
	navigation?: NavigationGrid | null;
	lastClear?: Point | null;
}

function makeWorld({ blocked = true } = {}) {
	const freeCalls: FreeCall[] = [];
	const world: WorldCollision & { blocked: boolean; freeCalls: FreeCall[] } = Object.assign(fromPartial<WorldCollision>({
		isBodyBlocked: () => world.blocked,
		freeBodyPosition: (position, navigation, lastClear) => {
			freeCalls.push({ navigation, lastClear: lastClear && { x: lastClear.x, y: lastClear.y, z: lastClear.z } });
			return { x: 9, y: 0, z: 9 };
		},
	}), { blocked, freeCalls });
	return world;
}

const position = new Vector3(1, 0, 2);

test('frees a body only after it has been stuck for half a second', () => {
	const collisionWorld = makeWorld();
	const check = createStuckCheck();
	const at = (now: number) => check.freePlace({ position, now, collisionWorld });

	assert.equal(at(1), null);
	assert.equal(at(1.3), null);
	assert.deepEqual(at(1.6), { x: 9, y: 0, z: 9 });
});

test('looks at most four times a second', () => {
	const collisionWorld = makeWorld({ blocked: false });
	let looks = 0;
	collisionWorld.isBodyBlocked = () => { looks++; return false; };
	const check = createStuckCheck();

	for (let now = 0; now < 1; now += 0.05) check.freePlace({ position, now, collisionWorld });

	assert.equal(looks, 4);
});

test('passes on the last place where the body was clear, and the route map', () => {
	const collisionWorld = makeWorld({ blocked: false });
	const navigation = fromPartial<NavigationGrid>({});
	const check = createStuckCheck();
	check.freePlace({ position, now: 0, collisionWorld });
	collisionWorld.blocked = true;

	check.freePlace({ position: new Vector3(5, 0, 5), now: 1, collisionWorld, navigation });
	check.freePlace({ position: new Vector3(5, 0, 5), now: 2, collisionWorld, navigation });

	assert.deepEqual(collisionWorld.freeCalls, [{ navigation, lastClear: { x: 1, y: 0, z: 2 } }]);
});

test('starts counting again after a pause, and forgets the clear place after a reset', () => {
	const collisionWorld = makeWorld({ blocked: false });
	const check = createStuckCheck();
	check.freePlace({ position, now: 0, collisionWorld });
	collisionWorld.blocked = true;
	check.freePlace({ position, now: 1, collisionWorld });

	check.pause();
	assert.equal(check.freePlace({ position, now: 2, collisionWorld }), null);

	check.reset();
	check.freePlace({ position, now: 3, collisionWorld });
	check.freePlace({ position, now: 4, collisionWorld });
	assert.equal(collisionWorld.freeCalls[0]?.lastClear, null);
});
