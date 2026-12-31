import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Bone, BoxGeometry, Group, Mesh, Quaternion, VectorKeyframeTrack } from 'three';
import { bodyPoses, clipBodyFrom, clipNameOf } from '../../resources/js/utils/clipBody.ts';
import { applyBoneQuaternions, boneNode, captureBoneQuaternions } from '../../resources/js/utils/boneQuaternions.ts';
import { loadPoseClip } from '../../resources/js/utils/poseClipCache.ts';
import { carriesClips, modelExtension, speaks } from '../../resources/js/utils/assistantBody.ts';
import { fromPartial } from './fromPartial.ts';
import type { Posture } from '../../resources/js/types/assistants.ts';
import type { ResidentPose } from '../../resources/js/types/world.ts';
import type { AssistantBody } from '../../resources/js/utils/assistantBody.ts';
import type { ClipBody } from '../../resources/js/utils/clipBody.ts';

const pose = (name: string, posture: Posture = 'standing'): ResidentPose => ({ name, posture, hold: false, vrmBlendshapes: [], animationUrl: null });

test('a humanoid keeps its poses as they are', () => {
	const poses = [pose('wave')];

	assert.equal(bodyPoses(poses, 'humanoid'), poses);
	assert.equal(bodyPoses(poses, undefined), poses);
});

test('a body that carries clips plays each pose from its clip and stands in its first idle clip', () => {
	const poses = bodyPoses([pose('walk'), pose('idle-02'), pose('idle-01'), pose('eat')], 'quadruped');

	assert.deepEqual(poses.map((entry) => [entry.name, clipNameOf(entry.animationUrl)]), [
		['walk', 'walk'], ['idle-02', 'idle-02'], ['idle-01', 'idle-01'], ['eat', 'eat'], ['default', 'idle-01'],
	]);
});

test('a body that carries clips keeps a default clip of its own, and has none without idle clips', () => {
	assert.deepEqual(bodyPoses([pose('Default'), pose('idle-01')], 'quadruped').map((entry) => entry.name), ['Default', 'idle-01']);
	assert.deepEqual(bodyPoses([pose('walk')], 'quadruped').map((entry) => entry.name), ['walk']);
});

test('an animation file URL names no clip', () => {
	assert.equal(clipNameOf('/storage/poses/wave.fbx'), null);
	assert.equal(clipNameOf(null), null);
});

test('a clip URL plays the clip the body carries', async () => {
	const walk = new AnimationClip('walk', 1, []);
	const body = fromPartial<ClipBody>({ clips: new Map([['walk', walk]]) });

	assert.equal(await loadPoseClip('clip:walk', body), walk);
	assert.equal(await loadPoseClip('clip:run', body), null);
});

test('a body that carries clips captures and restores its skeleton by bone name', () => {
	const scene = new Group();
	const root = new Bone();
	root.name = 'root';
	const tail = new Bone();
	tail.name = 'tail_01';
	root.add(tail);
	scene.add(root);
	const body = clipBodyFrom({ scene, animations: [new AnimationClip('wag-tail', 1, [])] });
	const rest = captureBoneQuaternions(body);

	tail.quaternion.set(0, 0.7071, 0, 0.7071);
	applyBoneQuaternions(body, rest);

	assert.deepEqual([...body.clips.keys()], ['wag-tail']);
	assert.equal(boneNode(body, 'tail_01'), tail);
	assert.deepEqual(tail.quaternion.toArray(), new Quaternion().toArray());
});

test('each body says what it can do, and an unknown body is an error', () => {
	assert.deepEqual([modelExtension('humanoid'), carriesClips('humanoid'), speaks('humanoid')], ['vrm', false, true]);
	assert.deepEqual([modelExtension('quadruped'), carriesClips('quadruped'), speaks('quadruped')], ['glb', true, false]);
	const unknownBody: string = 'serpent';
	assert.throws(() => speaks(unknownBody as AssistantBody), /Unknown assistant body/);
});

test('a body that carries clips stands with the lowest point of its rest pose on the ground', () => {
	const scene = new Group();
	const centred = new Mesh(new BoxGeometry(0.4, 0.848, 1));
	centred.position.y = 0.1;
	scene.add(centred);

	clipBodyFrom({ scene, animations: [] });
	scene.updateMatrixWorld(true);

	assert.ok(Math.abs(scene.position.y - 0.324) < 1e-6);
	assert.ok(Math.abs(centred.getWorldPosition(centred.position.clone()).y - 0.424) < 1e-6);
});

test('a body that carries clips stands with the lowest point of its standing clip\'s first frame on the ground, and keeps its rest pose', () => {
	const scene = new Group();
	const root = new Bone();
	root.name = 'root';
	root.add(new Mesh(new BoxGeometry(0.4, 0.848, 1)));
	scene.add(root);
	const crouch = new AnimationClip('idle-01', 1, [new VectorKeyframeTrack('root.position', [0, 1], [0, -0.05, 0, 0, 0, 0])]);

	const body = clipBodyFrom({ scene, animations: [crouch] }, 'idle-01');

	assert.ok(Math.abs(scene.position.y - 0.474) < 1e-6);
	assert.deepEqual(root.position.toArray(), [0, 0, 0]);
	assert.equal(body.clips.get('idle-01'), crouch);
});
