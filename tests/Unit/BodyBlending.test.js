import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Object3D, Quaternion, Vector3 } from 'three';
import { blendBoneQuaternions, captureBoneQuaternions, relaxArms } from '../../resources/js/utils/boneQuaternions.js';
import { easeExpressions } from '../../resources/js/utils/vrmExpressions.js';

const turned = (angle) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), angle);

function makeBody(metaVersion = '0') {
	const bones = { hips: new Object3D(), leftUpperArm: new Object3D(), rightUpperArm: new Object3D() };
	return { bones, meta: { metaVersion }, humanoid: { humanBones: bones, getNormalizedBoneNode: (name) => bones[name] ?? null } };
}

test('blends between two captured poses', () => {
	const body = makeBody();

	blendBoneQuaternions(body, new Map([['hips', turned(0)]]), new Map([['hips', turned(1)]]), 0.5);

	assert.ok(body.bones.hips.quaternion.angleTo(turned(0.5)) < 1e-6);
});

test('blends toward the pose the body is in when there is no target', () => {
	const body = makeBody();
	body.bones.hips.quaternion.copy(turned(1));

	blendBoneQuaternions(body, new Map([['hips', turned(0)]]), null, 0.25);

	assert.ok(body.bones.hips.quaternion.angleTo(turned(0.25)) < 1e-6);
});

test('leaves a bone alone when either pose lacks it', () => {
	const body = makeBody();
	const before = captureBoneQuaternions(body);

	blendBoneQuaternions(body, new Map([['hips', turned(1)], ['tail', turned(1)]]), new Map(), 1);

	assert.ok(body.bones.hips.quaternion.angleTo(before.get('hips')) < 1e-6);
});

test('lowers both arms by the same angle in opposite directions', () => {
	const body = makeBody();

	relaxArms(body);

	assert.notEqual(body.bones.leftUpperArm.rotation.z, 0);
	assert.equal(body.bones.rightUpperArm.rotation.z, -body.bones.leftUpperArm.rotation.z);
});

test('a body without a humanoid keeps its own stance', () => {
	assert.doesNotThrow(() => relaxArms({ bones: new Map() }));
});

test('eases expressions to their targets and the others back to nothing', () => {
	const shown = {};
	const body = { expressionManager: { setValue: (name, weight) => { shown[name] = weight; } } };
	const weights = { sad: 1 };

	easeExpressions(body, weights, [{ expression: 'happy', weight: 0.8 }, { expression: 'blink', weight: 1 }], 0.15);
	assert.deepEqual(shown, { sad: 0.5, happy: 0.4 });

	easeExpressions(body, weights, [{ expression: 'happy', weight: 0.8 }], 1);
	assert.deepEqual(shown, { sad: 0, happy: 0.8 });
});
