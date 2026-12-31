import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Object3D, SkinnedMesh } from 'three';

/** The rest rotations three-vrm keeps in a private field of the humanoid. */
interface NormalizedRig {
	_parentWorldRotations?: Partial<Record<VRMHumanBoneName, Quaternion>>;
	_boneRotations?: Partial<Record<VRMHumanBoneName, Quaternion>>;
}

const isSkinnedMesh = (node: Object3D): node is SkinnedMesh => 'isSkinnedMesh' in node;

const position = new Vector3();
const scale = new Vector3();

/**
 * Each named humanoid bone's normalized rotation that puts its raw bone where the VRM's skin was bound, so the model
 * keeps the pose it was made in. three-vrm sets raw = P⁻¹·n·P·B, P being the raw parent's rest world rotation and B the
 * raw bone's rest local rotation, so n = P·r·B⁻¹·P⁻¹ for the bound local rotation r. Bones the VRM lacks are left out.
 */
export function boundPoseRotations(vrm: VRM, bones: VRMHumanBoneName[]): Map<VRMHumanBoneName, Quaternion> {
	const sceneInverse = new Matrix4().copy(vrm.scene.matrixWorld).invert();
	const bound = new Map<Object3D, Matrix4>();
	vrm.scene.traverse((node) => {
		if (!isSkinnedMesh(node)) return;
		node.skeleton.bones.forEach((bone, index) => {
			const boneInverse = node.skeleton.boneInverses[index];
			if (boneInverse && !bound.has(bone)) bound.set(bone, new Matrix4().copy(node.bindMatrix).multiply(new Matrix4().copy(boneInverse).invert()));
		});
	});
	const boundRotation = (node: Object3D) => {
		const rotation = new Quaternion();
		(bound.get(node) ?? new Matrix4().multiplyMatrices(sceneInverse, node.matrixWorld)).decompose(position, rotation, scale);
		return rotation;
	};

	const rig = (vrm.humanoid as unknown as { _normalizedHumanBones?: NormalizedRig })._normalizedHumanBones;
	const rotations = new Map<VRMHumanBoneName, Quaternion>();
	for (const name of bones) {
		const raw = vrm.humanoid.getRawBoneNode(name);
		const parentRest = rig?._parentWorldRotations?.[name];
		const boneRest = rig?._boneRotations?.[name];
		if (!raw?.parent || !parentRest || !boneRest) continue;
		const wanted = boundRotation(raw.parent).invert().multiply(boundRotation(raw));
		rotations.set(name, parentRest.clone().multiply(wanted).multiply(boneRest.clone().invert()).multiply(parentRest.clone().invert()));
	}
	return rotations;
}
