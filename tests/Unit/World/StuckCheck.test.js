import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStuckCheck } from '../../../resources/js/components/world/navigation/stuckCheck.js';

function makeWorld({ blocked = true } = {}) {
	const world = {
		blocked,
		freeCalls: [],
		isBodyBlocked: () => world.blocked,
		freeBodyPosition: (position, navigation, lastClear) => {
			world.freeCalls.push({ navigation, lastClear: lastClear && { x: lastClear.x, y: lastClear.y, z: lastClear.z } });
			return { x: 9, y: 0, z: 9 };
		},
	};
	return world;
}

const position = { x: 1, y: 0, z: 2 };

test('frees a body only after it has been stuck for half a second', () => {
	const collisionWorld = makeWorld();
	const check = createStuckCheck();
	const at = (now) => check.freePlace({ position, now, collisionWorld });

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
	const navigation = {};
	const check = createStuckCheck();
	check.freePlace({ position, now: 0, collisionWorld });
	collisionWorld.blocked = true;

	check.freePlace({ position: { x: 5, y: 0, z: 5 }, now: 1, collisionWorld, navigation });
	check.freePlace({ position: { x: 5, y: 0, z: 5 }, now: 2, collisionWorld, navigation });

	assert.deepEqual(collisionWorld.freeCalls, [{ navigation, lastClear: position }]);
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
	assert.equal(collisionWorld.freeCalls[0].lastClear, null);
});
