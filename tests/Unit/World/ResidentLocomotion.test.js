import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group } from 'three';
import { createLocomotion } from '../../../resources/js/components/world/residents/residentLocomotion.js';
import { createStance } from '../../../resources/js/components/world/residents/residentStance.js';
import { createWalk } from '../../../resources/js/components/world/residents/routeFollowing.js';

const FRAME = 1 / 60;

function fakeClip(name, duration = 0.1) {
	const action = { name, time: 0, enabled: true, paused: false, reset: () => action, play: () => action, crossFadeFrom: () => action, getClip: () => ({ duration }), isRunning: () => true, setEffectiveWeight: () => action };
	return [name, { action }];
}

function walker({ names = ['walkStart', 'walk', 'walkStop', 'swim', 'swimToEdge'], collisionWorld = {} } = {}) {
	const locomotion = createLocomotion();
	const group = new Group();
	const stance = createStance();
	const [, { action: idleAction }] = fakeClip('standing');
	const frame = {
		group, stance, idleAction, clips: new Map(names.map((name) => fakeClip(name))), roams: false, isChatting: false, user: null, isPosing: false, isReturning: false,
		collisionWorld: { move: (position, x, z) => { position.x += x; position.z += z; }, isBodyBlocked: () => false, ...collisionWorld },
	};
	let elapsed = 0;
	const run = (seconds, change = {}) => {
		Object.assign(frame, change);
		for (let passed = 0; passed < seconds; passed += FRAME) {
			elapsed += FRAME;
			locomotion.step({ ...frame, elapsed, delta: FRAME });
		}
	};
	return { locomotion, group, stance, run };
}

const walkAhead = () => Object.assign(createWalk({ target: { x: 0, y: 0, z: -10 } }, [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }]), { heading: 0 });

test('a route makes a resident set off, walk and stop again when it ends', () => {
	const { locomotion, group, stance, run } = walker();
	run(0.1);
	assert.equal(locomotion.action.name, 'standing');
	stance.route = walkAhead();
	run(2);
	assert.equal(locomotion.isWalking, true);
	assert.equal(locomotion.action.name, 'walk');
	assert.ok(group.position.z < -1);
	stance.route.moving = false;
	run(0.05);
	assert.equal(locomotion.action.name, 'walkStop');
	run(0.3);
	assert.equal(locomotion.action.name, 'standing');
});

test('a resident turns toward their route before walking it', () => {
	const { locomotion, group, stance, run } = walker();
	stance.route = Object.assign(walkAhead(), { heading: Math.PI });
	run(0.1);
	assert.equal(locomotion.isWalking, false);
	assert.ok(Math.abs(group.rotation.y) > 0.5);
	assert.deepEqual([group.position.x, group.position.z], [0, 0]);
});

test('a roaming resident walks on short frames and stops when something is in the way', (t) => {
	t.mock.method(Math, 'random', () => 0.5);
	const { locomotion, group, run } = walker();
	run(8, { roams: true });
	assert.ok(Math.hypot(group.position.x, group.position.z) > 0.2);

	const blocked = walker({ collisionWorld: { move: () => {} } });
	blocked.run(6, { roams: true });
	assert.equal(blocked.locomotion.isWalking, false);
	assert.ok(locomotion.action);
});

test('a swimmer who stops at the side of the pool rests there until they set off again', () => {
	const { locomotion, stance, run } = walker({ collisionWorld: { isBodyBlocked: () => true } });
	stance.isSwimming = true;
	run(0.1);
	assert.equal(locomotion.isAtEdge, true);
	assert.equal(locomotion.action.name, 'swimToEdge');
	stance.route = walkAhead();
	run(1);
	assert.equal(locomotion.isAtEdge, false);
	assert.equal(locomotion.action.name, 'swim');
});

test('a resident turns to the user once when asked', () => {
	const { group, stance, run } = walker();
	stance.facesUser = true;
	run(1, { isChatting: true, user: { x: 0, y: 0, z: 5 } });
	assert.ok(Math.abs(Math.abs(group.rotation.y) - Math.PI) < 0.05);
	assert.equal(stance.facesUser, false);
});

test('a pose keeps the body from going back to the idle clip', () => {
	const { locomotion, run } = walker();
	run(0.1);
	const [, { action: sitting }] = fakeClip('sitting');
	run(0.1, { idleAction: sitting, isPosing: true });
	assert.equal(locomotion.action.name, 'standing');
	run(0.1, { isPosing: false });
	assert.equal(locomotion.action.name, 'sitting');
});

test('a new body starts over standing still', () => {
	const { locomotion, stance, run } = walker();
	stance.route = walkAhead();
	run(1);
	locomotion.reset();
	assert.deepEqual([locomotion.action, locomotion.isWalking, locomotion.isAtEdge], [null, false, false]);
});
