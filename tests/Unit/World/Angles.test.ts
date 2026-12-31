import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angleBetween, lerpAngle } from '../../../resources/js/components/world/navigation/angles.ts';

const isClose = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('turns the short way around, across the full circle too', () => {
	isClose(angleBetween(0, Math.PI / 2), Math.PI / 2);
	isClose(angleBetween(0.1, Math.PI * 2 - 0.1), -0.2);
	isClose(angleBetween(Math.PI * 4, 0.3), 0.3);
});

test('goes part of the way along the short turn', () => {
	isClose(lerpAngle(0.1, Math.PI * 2 - 0.1, 0.5), 0);
	isClose(lerpAngle(1, 2, 0), 1);
	isClose(lerpAngle(1, 2, 1), 2);
});
