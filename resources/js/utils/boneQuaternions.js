/**
 * Animation clips drive a VRM's *normalized* bones, and the raw ones are worked out
 * from them every frame, so bones are always read and written through
 * `getNormalizedBoneNode()`. A body that carries its own clips has no humanoid: its
 * clips drive its skeleton directly, listed by name in `body.bones` (see `clipBody.js`).
 */

/** The node a body's animation drives for a bone name. */
export function boneNode(body, name) {
	return body.humanoid ? body.humanoid.getNormalizedBoneNode(name) : body.bones?.get(name) ?? null;
}

function boneNames(body) {
	return body.humanoid ? Object.keys(body.humanoid.humanBones) : [...(body.bones?.keys() ?? [])];
}

export function captureBoneQuaternions(vrm) {
	const map = new Map();
	for (const name of boneNames(vrm)) {
		const node = boneNode(vrm, name);
		if (node) map.set(name, node.quaternion.clone());
	}
	return map;
}

export function applyBoneQuaternions(vrm, quatMap) {
	for (const [name, quat] of quatMap) {
		const node = boneNode(vrm, name);
		if (node) node.quaternion.copy(quat);
	}
}

/**
 * Turns each bone from one captured pose toward another, `progress` going from 0 to 1.
 * Without `to`, toward the pose the body is in now.
 */
export function blendBoneQuaternions(body, from, to, progress) {
	for (const [name, start] of from) {
		const node = boneNode(body, name);
		const end = to ? to.get(name) : node?.quaternion.clone();
		if (node && end) node.quaternion.slerpQuaternions(start, end, progress);
	}
}

/**
 * The left upper arm's z rotation that lowers a T-posed arm to a relaxed stance; the right arm takes the negative. VRM
 * 0.x and VRM 1.0 normalized arms turn opposite ways about z, so the sign follows the file's version.
 */
export function relaxedArmAngle(metaVersion) {
	return metaVersion === '0' ? 1.2 : -1.2;
}

/** Lowers the arms of a VRM, which loads in a T-pose. */
export function relaxArms(body) {
	const angle = relaxedArmAngle(body.meta?.metaVersion);
	const left = body.humanoid?.getNormalizedBoneNode('leftUpperArm');
	const right = body.humanoid?.getNormalizedBoneNode('rightUpperArm');
	if (left) left.rotation.z = angle;
	if (right) right.rotation.z = -angle;
}
