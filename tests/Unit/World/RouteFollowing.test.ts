import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceRoute, createFollowing, createWalk, distanceToEnd, findWay, reroute } from '../../../resources/js/components/world/residents/routeFollowing.ts';
import { fromPartial } from '../fromPartial.ts';
import type { GroundPoint, Point } from '../../../resources/js/types/world.ts';
import type { NavigationGrid } from '../../../resources/js/components/world/navigation/worldNavigation.ts';

type BodyOnRoute = Parameters<typeof advanceRoute>[1];

const point = (x: number, z = 0) => ({ x, y: 0, z });
const straightWay = (from: Point, to: Point) => [from, to];

function fakeGrid(overrides: Partial<NavigationGrid> = {}) {
	const blocked: [from: GroundPoint, to: GroundPoint][] = [];
	const grid = fromPartial<NavigationGrid>({ findPath: straightWay, findPathNear: straightWay, nearestPoint: ({ x, z }) => point(x, z), blockStep: (from, to) => { blocked.push([from, to]); }, ...overrides });
	return Object.assign(grid, { blocked });
}

const bodyAt = (position: Point, overrides: Partial<BodyOnRoute> = {}): BodyOnRoute => ({ grid: fakeGrid(), position, facing: 0, isWalking: true, isSwimming: false, elapsed: 0, ...overrides });

test('a walk heads for each waypoint in turn and completes at the last one', () => {
	const walk = createWalk({ target: point(4, -4) }, [point(0), point(4), point(4, -4)]);
	assert.equal(advanceRoute(walk, bodyAt(point(0))), null);
	assert.ok(Math.abs(Math.sin(walk.heading ?? NaN) + 1) < 1e-9);
	assert.equal(advanceRoute(walk, bodyAt(point(3.9))), null);
	assert.ok(Math.abs(Math.sin(walk.heading ?? NaN)) < 0.1);
	assert.ok(Math.abs(distanceToEnd(walk, point(4)) - 4) < 1e-9);
	assert.deepEqual(advanceRoute(walk, bodyAt(point(4, -3.9))), { outcome: 'completed', reason: null });
	assert.equal(walk.moving, false);
});

test('a walk to where the body already is completes at once', () => {
	assert.equal(advanceRoute(createWalk({ target: point(0) }, [point(0)]), bodyAt(point(0)))?.outcome, 'completed');
});

test('a stuck walk backs off, then rules the spot out, then gives up', () => {
	const grid = fakeGrid();
	const walk = createWalk({ target: point(4) }, [point(0), point(4)]);
	let elapsed = 0;
	const standStill = () => {
		advanceRoute(walk, bodyAt(point(0), { grid, elapsed }));
		elapsed += 3;
		return advanceRoute(walk, bodyAt(point(0), { grid, elapsed }));
	};
	assert.equal(standStill(), null);
	assert.deepEqual([walk.replans, walk.waypoints.length, grid.blocked.length], [1, 3, 0]);
	standStill();
	assert.deepEqual([walk.replans, walk.waypoints.length, grid.blocked.length], [2, 2, 1]);
	standStill();
	assert.deepEqual(standStill(), { outcome: 'failed', reason: 'got stuck on the way' });
});

test('standing still before the walk starts does not count as being stuck', () => {
	const walk = createWalk({ target: point(4) }, [point(0), point(4)]);
	advanceRoute(walk, bodyAt(point(0), { isWalking: false }));
	assert.equal(advanceRoute(walk, bodyAt(point(0), { isWalking: false, elapsed: 5 })), null);
	assert.equal(walk.replans, 0);
});

test('following waits close by, sets off once the target is further away and never ends by itself', () => {
	let target = point(1);
	const following = createFollowing(() => target);
	advanceRoute(following, bodyAt(point(0)));
	assert.equal(following.moving, false);
	target = point(1.8);
	advanceRoute(following, bodyAt(point(0), { elapsed: 1 }));
	assert.equal(following.moving, false);
	target = point(5);
	advanceRoute(following, bodyAt(point(0), { elapsed: 2 }));
	assert.equal(following.moving, true);
	assert.equal(distanceToEnd(following, point(0)), Infinity);
	assert.equal(advanceRoute(following, bodyAt(point(4), { elapsed: 3 })), null);
	assert.equal(following.moving, false);
});

test('a body moved off its walk finds the way again from where it is, or fails to', () => {
	const walk = createWalk({ target: point(4) }, [point(0), point(4)]);
	assert.equal(reroute(walk, bodyAt(point(0, 3), { elapsed: 7 })), true);
	assert.deepEqual([walk.waypoints[0], walk.progressAt], [point(0, 3), 7]);
	assert.equal(reroute(walk, bodyAt(point(0, 3), { grid: fakeGrid({ findPath: () => null }) })), false);
	assert.equal(reroute(createFollowing(() => null), bodyAt(point(0), { grid: null })), true);
});

test('somebody swimming to the user looks for the side of the pool', () => {
	const [exact, near, poolside] = [[point(4)], [point(3)], [point(2)]];
	const grid = fakeGrid({ findPath: () => exact, findPathNear: (from, to, radius) => (radius ? poolside : near) });
	assert.equal(findWay(grid, point(0), { target: point(4), towardUser: true }, true), poolside);
	assert.equal(findWay(grid, point(0), { target: point(4), towardUser: true }, false), exact);
	assert.equal(findWay(grid, point(0), { target: point(4), near: true }, false), near);
});
