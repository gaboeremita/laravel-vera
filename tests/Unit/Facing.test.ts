import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, KeyframeTrack, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { facingForward } from '../../resources/js/utils/facing.ts';
import { fromPartial } from './fromPartial.ts';
import type { VRM } from '@pixiv/three-vrm';

const vrm = fromPartial<VRM>({ humanoid: { getNormalizedBoneNode: (bone) => fromPartial<Object3D>({ name: `Normalized_${bone}` }) } });
const facing = (degrees: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (degrees * Math.PI) / 180).toArray();
const track = (bone: string, headings: number[]) => new QuaternionKeyframeTrack(`Normalized_${bone}.quaternion`, headings.map((_, index) => index), headings.flatMap(facing));
const headingsOf = ({ values }: KeyframeTrack) => Array.from({ length: values.length / 4 }, (_, index) => {
	const { y, w } = new Quaternion().fromArray(values, index * 4);
	return Math.round((2 * Math.atan2(y, w) * 180) / Math.PI);
});

test('turns a clip to face ahead on average and keeps its own movement', () => {
	const original = track('hips', [20, 30, 25]);
	const clip = new AnimationClip('talk', 2, [original, track('spine', [10, 10, 10])]);

	const [hips, spine] = facingForward(clip, vrm).tracks;
	assert.ok(hips && spine);

	assert.deepEqual(headingsOf(hips), [-5, 5, 0]);
	assert.deepEqual(headingsOf(spine), [10, 10, 10]);
	assert.deepEqual(headingsOf(original), [20, 30, 25]);
});
