import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaultPoseFor, findWorldMotionPose, isWorldMotionPose, residentClips, resolvePose } from '../../../resources/js/components/world/residents/worldMotionPoses.ts';
import { fromPartial } from '../fromPartial.ts';
import type { Posture } from '../../../resources/js/types/assistants.ts';
import type { ResidentPose } from '../../../resources/js/types/world.ts';

const pose = (name: string, posture?: Posture, animationUrl?: string) => fromPartial<ResidentPose>({ name, posture, animationUrl });
const standing = pose('default', 'standing', 'stand.vrma');
const sitting = pose('default', 'sitting', 'sit.vrma');
const standingLaugh = pose('laugh', 'standing', 'laugh-standing.vrma');
const sittingLaugh = pose('laugh', 'sitting', 'laugh-sitting.vrma');
const poses = [
	standing,
	sitting,
	standingLaugh,
	sittingLaugh,
	pose('dance', 'standing', 'dance.vrma'),
	pose('stretch', 'lying', 'stretch.vrma'),
	pose('walk', 'sitting', 'scoot.vrma'),
];

test('resolvePose plays the version for the posture a resident is in', () => {
	assert.equal(resolvePose(poses, 'laugh', 'sitting'), sittingLaugh);
	assert.equal(resolvePose(poses, 'Laugh', 'standing'), standingLaugh);
});

test('resolvePose gives nothing when the pose has no version for that posture', () => {
	assert.equal(resolvePose(poses, 'dance', 'sitting'), null);
	assert.equal(resolvePose(poses, 'stretch', 'sitting'), null);
	assert.equal(resolvePose(poses, 'backflip', 'standing'), null);
});

test('resolvePose treats poses without a posture as standing', () => {
	const wave = pose('wave');
	assert.equal(resolvePose([wave], 'wave', 'standing'), wave);
	assert.equal(resolvePose([wave], 'wave', 'reclining'), null);
});

test('defaultPoseFor returns the posture default or the standing default', () => {
	assert.equal(defaultPoseFor(poses, 'sitting'), sitting);
	assert.equal(defaultPoseFor(poses, 'lying'), standing);
	assert.equal(defaultPoseFor([], 'lying'), null);
});

test('world motion poses come from standing poses only', () => {
	assert.equal(findWorldMotionPose(poses, 'walk'), null);
});

test('swim motions come from swimming poses only', () => {
	const swim = pose('Swimming', 'swimming', 'swim.vrma');
	const swimToEdge = pose('swimming_to_edge', 'swimming', 'edge.vrma');
	const library = [pose('swim', 'standing', 'wrong.vrma'), swim, swimToEdge];
	assert.equal(findWorldMotionPose(library, 'swim'), swim);
	assert.equal(findWorldMotionPose(library, 'swimToEdge'), swimToEdge);
});

test('talking has a standing and a sitting version', () => {
	const standingTalk = pose('talk', 'standing');
	const sittingTalk = pose('Talking', 'sitting');
	assert.equal(findWorldMotionPose([standingTalk, sittingTalk], 'talk'), standingTalk);
	assert.equal(findWorldMotionPose([standingTalk, sittingTalk], 'talkSitting'), sittingTalk);
	assert.equal(findWorldMotionPose([pose('talk', 'lying')], 'talkSitting'), null);
});

test('talking poses stay out of the regular pose lists', () => {
	assert.equal(isWorldMotionPose(pose('talk', 'sitting')), true);
	assert.equal(isWorldMotionPose(pose('talk', 'lying')), false);
});

test('a body keeps a clip ready for each motion and resting posture it has a pose for', () => {
	const clips = new Map(residentClips([...poses, pose('swim-to-edge', 'swimming', 'edge.vrma')]).map((clip) => [clip.name, clip]));
	assert.deepEqual([...clips.keys()], ['standing', 'swimToEdge', 'sitting']);
	assert.deepEqual(clips.get('standing'), { name: 'standing', url: 'stand.vrma', loops: true, staysInPlace: true, isStanding: true });
	assert.deepEqual(clips.get('sitting'), { name: 'sitting', url: 'sit.vrma', loops: true, staysInPlace: false, isStanding: false });
	assert.equal(clips.get('swimToEdge')?.holdsEnd, true);
});
