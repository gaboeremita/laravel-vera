import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ray, Triangle, Vector3 } from 'three';
import { placementAlong } from '../../../resources/js/components/world/residents/residentPlacement.ts';
import { fromPartial } from '../fromPartial.ts';
import type { Point } from '../../../resources/js/types/world.ts';
import type { WorldCollision } from '../../../resources/js/components/world/navigation/collisionCheck.ts';
import type { NavigationGrid } from '../../../resources/js/components/world/navigation/worldNavigation.ts';

const ray = new Ray(new Vector3(0, 1.6, 0), new Vector3(0, 0, -1));
const wallHit = new Vector3(0, 1.2, -3);
const floor = { x: 0, y: 0, z: -3 };

function worldHitting(position: Vector3 | null, { stuck = false } = {}) {
	return fromPartial<WorldCollision>({
		octree: { rayIntersect: () => (position ? { position, distance: 3, triangle: new Triangle() } : false) },
		groundBelow: ({ x, z }: Point) => ({ x, y: 0, z }),
		isBodyStuck: () => stuck,
	});
}

test('a ray that meets nothing has no placement', () => {
	const navigation = fromPartial<NavigationGrid>({ isComplete: true, standingPointNear: () => assert.fail('nothing to stand near') });
	assert.equal(placementAlong(ray, worldHitting(null), navigation), null);
});

test('a finished grid moves the ground under the hit to the nearest standing point', () => {
	const standing = { x: 0.2, y: 0, z: -2.8 };
	const navigation = fromPartial<NavigationGrid>({
		isComplete: true,
		standingPointNear: (point) => {
			assert.deepEqual(point, floor);
			return standing;
		},
	});
	assert.equal(placementAlong(ray, worldHitting(wallHit), navigation), standing);
});

test('a finished grid with no standing point nearby has no placement', () => {
	assert.equal(placementAlong(ray, worldHitting(wallHit), fromPartial<NavigationGrid>({ isComplete: true, standingPointNear: () => null })), null);
});

test('while the grid builds, the ground under the hit is used when a body fits there', () => {
	const building = fromPartial<NavigationGrid>({ isComplete: false, standingPointNear: () => assert.fail('the grid is not ready') });
	assert.deepEqual(placementAlong(ray, worldHitting(wallHit), building), floor);
	assert.deepEqual(placementAlong(ray, worldHitting(wallHit), null), floor);
	assert.equal(placementAlong(ray, worldHitting(wallHit, { stuck: true }), building), null);
});
