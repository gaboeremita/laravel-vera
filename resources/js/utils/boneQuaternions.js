// vrm.humanoid.humanBones returns the *raw* bones — a different node than
// the *normalized* ones AnimationMixer clips actually target (built via
// getNormalizedBoneNode() in both createVRMAnimationClip and
// mixamoRetargeting.js) and that vrm.update() re-derives raw bones from
// every frame. Reading/writing the raw set here would silently do nothing
// (or get immediately overwritten) — every VRM bone lookup in this file must
// go through getNormalizedBoneNode() to touch the nodes actually being driven.
// A body that carries its own clips has no humanoid; its clips drive its
// skeleton's bones directly, listed by name in body.bones (see clipBody.js).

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
