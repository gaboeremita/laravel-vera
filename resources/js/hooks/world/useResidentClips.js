import { useEffect, useRef } from 'react';
import { AnimationMixer, LoopOnce, LoopRepeat } from 'three';
import { carriesClips } from '../../utils/assistantBody.js';
import { boneNode } from '../../utils/boneQuaternions.js';
import { loadPoseClip } from '../../utils/poseClipCache.js';
import { makeClipInPlace } from '../../components/world/residents/residentMotion.js';
import { residentClips } from '../../components/world/residents/worldMotionPoses.js';

/** How high a clip starts the hips, or undefined when it doesn't move them. */
export function hipsHeightOf(clip, vrm) {
	const hips = vrm.humanoid && boneNode(vrm, 'hips');
	return hips ? clip.tracks.find((track) => track.name === `${hips.name}.position`)?.values[1] : undefined;
}

/**
 * The clips a resident's body keeps ready to play, in `clipsRef` by the names
 * residentClips gives them, each as its action and how high it holds the hips.
 */
export default function useResidentClips({ loaded, bodyRef, assistant, poses }) {
	const mixerRef = useRef(null);
	const clipsRef = useRef(new Map());

	useEffect(() => {
		if (!loaded || !bodyRef.current) return undefined;
		const { vrm } = bodyRef.current;
		const clips = clipsRef.current;
		const mixer = new AnimationMixer(vrm.scene);
		mixerRef.current = mixer;
		let cancelled = false;
		// A body's own clips already play in place, and their root translation is what keeps the feet on the ground.
		const keepsTranslation = carriesClips(assistant.body);
		const load = async ({ name, url, loops, staysInPlace, isStanding, holdsEnd = false }) => {
			try {
				const clip = await loadPoseClip(url, vrm, { hovering: assistant.hovers === true && isStanding });
				if (cancelled || !clip) return;
				const action = mixer.clipAction(staysInPlace && !keepsTranslation ? makeClipInPlace(clip) : clip);
				action.setLoop(loops ? LoopRepeat : LoopOnce, loops ? Infinity : 1);
				action.clampWhenFinished = holdsEnd;
				clips.set(name, { action, hipsHeight: hipsHeightOf(clip, vrm) });
			} catch (error) {
				console.error(`[useResidentClips] could not load ${assistant.name}'s ${name} animation`, error);
			}
		};
		void Promise.all(residentClips(poses).map(load));
		return () => {
			cancelled = true;
			mixer.stopAllAction();
			mixerRef.current = null;
			clips.clear();
		};
	}, [loaded, bodyRef, assistant.body, assistant.hovers, assistant.name, poses]);

	return { mixerRef, clipsRef };
}
