import { AnimationMixer, Box3 } from 'three';
import { carriesClips } from './assistantBody.js';

const CLIP_URL_PREFIX = 'clip:';

/** The animation URL of a pose played from a clip its body's model carries. */
export const clipUrl = (name) => `${CLIP_URL_PREFIX}${name}`;

/** The name of the model clip an animation URL points at, or null for an animation file's URL. */
export function clipNameOf(url) {
	return typeof url === 'string' && url.startsWith(CLIP_URL_PREFIX) ? url.slice(CLIP_URL_PREFIX.length) : null;
}

/**
 * A body's poses with their animations. A body that carries its own clips plays each pose from the clip of the same
 * name, and stands in the first of its idle clips, by name, as its standing default.
 *
 * @param {Array<{name: string, posture?: string, animationUrl?: ?string}>} poses
 */
export function bodyPoses(poses = [], body) {
	if (!carriesClips(body)) return poses;
	const clipPoses = poses.map((pose) => ({ ...pose, animationUrl: clipUrl(pose.name) }));
	const hasDefault = clipPoses.some((pose) => (pose.posture ?? 'standing') === 'standing' && pose.name.trim().toLowerCase() === 'default');
	const idle = clipPoses
		.filter((pose) => (pose.posture ?? 'standing') === 'standing' && pose.name.trim().toLowerCase().startsWith('idle'))
		.map((pose) => pose.name)
		.sort()[0];
	if (hasDefault || !idle) return clipPoses;
	return [...clipPoses, { name: 'default', posture: 'standing', hold: false, vrmBlendshapes: [], animationUrl: clipUrl(idle) }];
}

/**
 * A loaded glTF body that carries its own clips, in the shape the world plays: its scene, its clips by name and its
 * bones by name. A glTF model's origin can sit anywhere, so the scene is raised or lowered until its lowest point is at
 * the origin, where the world puts the ground under a body: its lowest point at the first frame of the clip it stands
 * in, or of its rest pose without one.
 */
export function clipBodyFrom(gltf, standingClipName = null) {
	const bones = new Map();
	gltf.scene.traverse((node) => {
		if (node.isBone) bones.set(node.name, node);
	});
	const clips = new Map(gltf.animations.map((clip) => [clip.name, clip]));
	const lowest = lowestPoint(gltf.scene, [...bones.values()], clips.get(standingClipName) ?? null);
	if (lowest !== null) gltf.scene.position.y -= lowest;
	return { scene: gltf.scene, clips, bones };
}

function lowestPoint(scene, bones, clip) {
	const rest = bones.map((bone) => [bone, bone.position.clone(), bone.quaternion.clone(), bone.scale.clone()]);
	const mixer = clip ? new AnimationMixer(scene) : null;
	if (mixer) {
		mixer.clipAction(clip).play();
		mixer.setTime(0);
	}
	scene.updateMatrixWorld(true);
	const bounds = new Box3().setFromObject(scene, true);
	if (mixer) {
		mixer.stopAllAction();
		mixer.uncacheRoot(scene);
		for (const [bone, position, quaternion, scale] of rest) {
			bone.position.copy(position);
			bone.quaternion.copy(quaternion);
			bone.scale.copy(scale);
		}
		scene.updateMatrixWorld(true);
	}
	return bounds.isEmpty() ? null : bounds.min.y;
}
