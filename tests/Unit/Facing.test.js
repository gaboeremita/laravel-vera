import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { facingForward } from '../../resources/js/utils/facing.js';

const vrm = { humanoid: { getNormalizedBoneNode: (bone) => ({ name: `Normalized_${bone}` }) } };
const facing = (degrees) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180).toArray();
const track = (bone, headings) => new QuaternionKeyframeTrack(`Normalized_${bone}.quaternion`, headings.map((_, index) => index), headings.flatMap(facing));
const headingsOf = ({ values }) => Array.from({ length: values.length / 4 }, (_, index) => Math.round((2 * Math.atan2(values[index * 4 + 1], values[index * 4 + 3]) * 180) / Math.PI));

test('turns a clip to face ahead on average and keeps its own movement', () => {
	const clip = new AnimationClip('talk', 2, [track('hips', [20, 30, 25]), track('spine', [10, 10, 10])]);

	const [hips, spine] = facingForward(clip, vrm).tracks;

	assert.deepEqual(headingsOf(hips), [-5, 5, 0]);
	assert.deepEqual(headingsOf(spine), [10, 10, 10]);
	assert.deepEqual(headingsOf(clip.tracks[0]), [20, 30, 25]);
});
