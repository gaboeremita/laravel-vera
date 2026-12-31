import assert from 'node:assert/strict';
import { test } from 'node:test';
import { totalScore } from '../../../resources/js/utils/world/endingScore.ts';

const scores = (...values: number[]) => values.map((score, index) => ({ dimension: `dimension ${index + 1}`, score }));

test('the total of a single dimension is its score', () => {
	assert.equal(totalScore(scores(7)), 7);
});

test('the total of several dimensions is their average to one decimal', () => {
	assert.equal(totalScore(scores(7, 8)), 7.5);
	assert.equal(totalScore(scores(7, 8, 8)), 7.7);
});

test('an ending without scores has no total', () => {
	assert.equal(totalScore([]), null);
	assert.equal(totalScore(undefined), null);
});
