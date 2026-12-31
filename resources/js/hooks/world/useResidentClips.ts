import { useEffect, useRef } from 'react';
import { AnimationMixer, LoopOnce, LoopRepeat } from 'three';
import type { RefObject } from 'react';
import type { AnimationClip } from 'three';
import type { ResidentAssistant, ResidentPose } from '../../types/world.ts';
import type { LoadedBody } from '../../utils/clipBody.ts';
import type { ReadyClips } from '../../components/world/residents/residentLocomotion.ts';
import type { ResidentClip } from '../../components/world/residents/worldMotionPoses.ts';
import type { ResidentBody } from './useResidentBody.ts';
import { carriesClips } from '../../utils/assistantBody.ts';
import { boneNode } from '../../utils/boneQuaternions.ts';
import { loadPoseClip } from '../../utils/poseClipCache.ts';
import { makeClipInPlace } from '../../components/world/residents/residentMotion.ts';
import { residentClips } from '../../components/world/residents/worldMotionPoses.ts';

/** How high a clip starts the hips, or undefined when it doesn't move them. */
export function hipsHeightOf(clip: AnimationClip, vrm: LoadedBody): number | undefined {
	const hips = vrm.humanoid && boneNode(vrm, 'hips');
	return hips ? clip.tracks.find((track) => track.name === `${hips.name}.position`)?.values[1] : undefined;
}

interface ResidentClipsOptions {
	loaded: boolean;
	bodyRef: RefObject<ResidentBody | null>;
	assistant: ResidentAssistant;
	poses: ResidentPose[];
}

interface LoadedClips {
	mixerRef: RefObject<AnimationMixer | null>;
	clipsRef: RefObject<ReadyClips>;
}

/**
 * The clips a resident's body keeps ready to play, in `clipsRef` by the names
 * residentClips gives them, each as its action and how high it holds the hips.
 */
export default function useResidentClips({ loaded, bodyRef, assistant, poses }: ResidentClipsOptions): LoadedClips {
	const mixerRef = useRef<AnimationMixer | null>(null);
	const clipsRef = useRef<ReadyClips>(new Map());

	useEffect(() => {
		if (!loaded || !bodyRef.current) return undefined;
		const { vrm } = bodyRef.current;
		const clips = clipsRef.current;
		const mixer = new AnimationMixer(vrm.scene);
		mixerRef.current = mixer;
		let cancelled = false;
		// A body's own clips already play in place, and their root translation is what keeps the feet on the ground.
		const keepsTranslation = carriesClips(assistant.body);
		const load = async ({ name, url, loops, staysInPlace, isStanding, holdsEnd = false }: ResidentClip) => {
			try {
				const clip = await loadPoseClip(url, vrm, { hovering: assistant.hovers && isStanding });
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
