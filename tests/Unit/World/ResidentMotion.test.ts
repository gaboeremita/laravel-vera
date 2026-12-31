import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationClip, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { facingAngleForMovement, fadesIdleForPose, headingToward, idleWait, makeClipInPlace, modelYaw, shouldFaceUser, speakingSeconds, turnTowardsAngle } from '../../../resources/js/components/world/residents/residentMotion.ts';
import { relaxedArmAngle } from '../../../resources/js/utils/boneQuaternions.ts';
import { findWorldMotionPose } from '../../../resources/js/components/world/residents/worldMotionPoses.ts';
import { fromPartial } from '../fromPartial.ts';
import type { AnimationAction } from 'three';

test('faces the avatar front in its direction of travel', () => {
	assert.equal(facingAngleForMovement(0, -1), 0);
	assert.equal(facingAngleForMovement(0, 1), Math.PI);
	assert.equal(facingAngleForMovement(0, 0), null);
});

test('turns through the shortest direction without involving the camera', () => {
	assert.ok(turnTowardsAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5) > Math.PI);
});

test('selects only an explicitly named walk pose', () => {
	const walkPose = { name: 'Walking', animationUrl: '/walk.vrma' };
	assert.equal(findWorldMotionPose([{ name: 'wave' }, walkPose], 'walk'), walkPose);
	assert.equal(findWorldMotionPose([{ name: 'moonwalk' }], 'walk'), null);
});

test('removes root-motion tracks from a walk clip', () => {
	const clip = new AnimationClip('walk', 1, [new VectorKeyframeTrack('hips.position', [0], [0, 1, 0]), new QuaternionKeyframeTrack('hips.quaternion', [0], [0, 0, 0, 1])]);

	assert.deepEqual(makeClipInPlace(clip).tracks.map((track) => track.name), ['hips.quaternion']);
});

test('a resident turns to the user only when asked, while talking and still', () => {
	assert.equal(shouldFaceUser({ requested: true, inConversation: true }), true);
	assert.equal(shouldFaceUser({ requested: false, inConversation: true }), false);
	assert.equal(shouldFaceUser({ requested: true, inConversation: false }), false);
	assert.equal(shouldFaceUser({ requested: true, inConversation: true, routing: true }), false);
	assert.equal(shouldFaceUser({ requested: true, inConversation: true, placing: true }), false);
	assert.equal(shouldFaceUser({ requested: true, inConversation: true, restingOnSpot: true }), false);
	assert.equal(shouldFaceUser({ requested: true, inConversation: true, wandering: true }), false);
});

test('the heading toward the user matches the heading for moving toward them', () => {
	const from = { x: 1, z: 2 };
	const to = { x: -3, z: 5 };
	assert.equal(headingToward(from, to), facingAngleForMovement(to.x - from.x, to.z - from.z));
});

test('saying a line without a voice takes time by its length, within limits', () => {
	assert.equal(speakingSeconds('one two three four five'), 2);
	assert.equal(speakingSeconds('Hi.'), 1.5);
	assert.equal(speakingSeconds('word '.repeat(200)), 20);
	assert.equal(speakingSeconds('   '), 0);
});

test('a one-off pose fades out whatever clip the resident idles in instead of averaging with it', () => {
	const [standingIdle, talk, wave] = [fromPartial<AnimationAction>({}), fromPartial<AnimationAction>({}), fromPartial<AnimationAction>({})];
	assert.equal(fadesIdleForPose({ idle: talk, pose: wave }), true);
	assert.equal(fadesIdleForPose({ idle: standingIdle, pose: wave }), true);
	assert.equal(fadesIdleForPose({ idle: wave, pose: wave }), false);
	assert.equal(fadesIdleForPose({ idle: null, pose: wave }), false);
});

test('a resident settles in and decides half as often while resting on something', () => {
	const middle = () => 0.5;
	assert.equal(idleWait('standing', middle), 20000);
	assert.equal(idleWait('sitting', middle), 40000);
	assert.equal(idleWait('reclining', middle), 40000);
	assert.equal(idleWait('lying', middle), 40000);
	assert.equal(idleWait('swimming', middle), 20000);
});

test('a model faces -Z inside its resident whichever VRM version it was exported as', () => {
	const frontOf = (metaVersion: string, nativeFrontZ: number) => Math.round(Math.cos(modelYaw(metaVersion)) * nativeFrontZ);

	assert.equal(frontOf('0', -1), -1);
	assert.equal(frontOf('1', 1), -1);
});

test('the relaxed stance lowers the arms whichever VRM version the model was exported as', () => {
	// A left upper arm pointing out along its normalized +X: VRM 0.x turns it with the rotation's sign, VRM 1.0 against it.
	const handHeight = (metaVersion: string) => (metaVersion === '0' ? -1 : 1) * Math.sin(relaxedArmAngle(metaVersion));

	assert.ok(handHeight('0') < 0);
	assert.ok(handHeight('1') < 0);
});
