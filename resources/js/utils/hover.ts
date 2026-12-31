import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm';
import { AnimationClip, QuaternionKeyframeTrack } from 'three';
import type { Quaternion } from 'three';
import { boundPoseRotations } from './boundPose.ts';

export const HOVER_HEIGHT = 0.12;
export const HOVER_BOB_HEIGHT = 0.03;
export const HOVER_BOB_SECONDS = 4;

const LEG_BONES: VRMHumanBoneName[] = ['leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes'];

/** How far above its rest height a hovering body drifts at a moment, bobbing slowly around that height. */
export function hoverBob(elapsedSeconds: number): number {
	return Math.sin((elapsedSeconds / HOVER_BOB_SECONDS) * Math.PI * 2) * HOVER_BOB_HEIGHT;
}

export function hoverOffset(elapsedSeconds: number): number {
	return HOVER_HEIGHT + hoverBob(elapsedSeconds);
}

type BoneRotations = Map<VRMHumanBoneName, Quaternion>;

const heldLegs = new WeakMap<VRM, BoneRotations>();

function boundLegRotations(vrm: VRM): BoneRotations {
	const held = heldLegs.get(vrm) ?? boundPoseRotations(vrm, LEG_BONES);
	heldLegs.set(vrm, held);
	return held;
}

/** The clip with its leg tracks replaced by the legs' bound pose, so a hovering body's legs keep the pose they were modelled in. */
export function withHeldLegs(clip: AnimationClip, vrm: VRM, legRotations: BoneRotations = boundLegRotations(vrm)): AnimationClip {
	const legNodes = new Map<string, VRMHumanBoneName>();
	for (const bone of LEG_BONES) {
		const node = vrm.humanoid.getNormalizedBoneNode(bone)?.name;
		if (node) legNodes.set(node, bone);
	}
	const tracks = clip.tracks.filter((track) => !legNodes.has(track.name.slice(0, track.name.lastIndexOf('.'))));
	for (const [node, bone] of legNodes) {
		const rotation = legRotations.get(bone);
		if (rotation) tracks.push(new QuaternionKeyframeTrack(`${node}.quaternion`, [0], rotation.toArray()));
	}
	return new AnimationClip(clip.name, clip.duration, tracks);
}
