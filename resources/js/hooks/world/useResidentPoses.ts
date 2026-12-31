import { useCallback, useEffect, useMemo, useRef } from 'react';
import { LoopOnce, LoopRepeat } from 'three';
import type { RefObject } from 'react';
import type { AnimationAction, AnimationMixer } from 'three';
import type { ExpressionWeight, Posture } from '../../types/assistants.ts';
import type { ResidentPose } from '../../types/world.ts';
import type { BoneQuaternions } from '../../utils/boneQuaternions.ts';
import type { LoadedBody } from '../../utils/clipBody.ts';
import type { Locomotion } from '../../components/world/residents/residentLocomotion.ts';
import type { ResidentStance } from '../../components/world/residents/residentStance.ts';
import type { ResidentBody } from './useResidentBody.ts';
import { blendBoneQuaternions, captureBoneQuaternions } from '../../utils/boneQuaternions.ts';
import { loadPoseClip } from '../../utils/poseClipCache.ts';
import { EXPRESSION_HOLD_SECONDS, easeExpressions } from '../../utils/vrmExpressions.ts';
import { fadesIdleForPose } from '../../components/world/residents/residentMotion.ts';
import { resolvePose } from '../../components/world/residents/worldMotionPoses.ts';
import { hipsHeightOf } from './useResidentClips.ts';

// Longer than the portrait's blend: a resident is seen whole, where a quick return to standing looks like a jerk.
const RETURN_SECONDS = 0.6;
const FADE_SECONDS = 0.25;
const NOT_PLAYED = { played: false };
const PLAYED = { played: true };

/** Whether a pose was played to its end. */
interface PoseResult {
	played: boolean;
}

interface PosePlayback {
	latest: number;
	isPosing: boolean;
	hasAnimation: boolean;
	shownFor: number;
	blendshapes: ExpressionWeight[];
	weights: Record<string, number>;
	returning: { elapsed: number; from: BoneQuaternions } | null;
	end: ((result: PoseResult) => void) | null;
}

interface PlayedClip {
	action: AnimationAction;
	mixer: AnimationMixer;
	vrm: LoadedBody;
	turn: number;
}

interface ResidentPosesOptions {
	loaded: boolean;
	bodyRef: RefObject<ResidentBody | null>;
	stanceRef: RefObject<ResidentStance>;
	mixerRef: RefObject<AnimationMixer | null>;
	locomotion: Locomotion;
	poses: ResidentPose[];
	hovers: boolean;
}

export interface ResidentPosing {
	/** Strikes a pose in the posture the resident is in, and resolves to whether it played once it is over. */
	play: (name: string, posture?: Posture) => Promise<PoseResult>;
	/** Eases the body out of a pose that ended, and the face toward the expression that goes with the current one. */
	ease: (delta: number) => void;
	readonly isPosing: boolean;
	readonly isReturning: boolean;
}

/**
 * Plays the poses a resident is asked to strike over whatever their body is
 * doing. One that is held becomes what they idle in (`stance.heldPose`); any
 * other plays once and eases back. The expression that goes with a pose lasts
 * as long as it does, or a moment when the pose has no animation.
 */
export default function useResidentPoses({ loaded, bodyRef, stanceRef, mixerRef, locomotion, poses, hovers }: ResidentPosesOptions): ResidentPosing {
	const playbackRef = useRef<PosePlayback>({ latest: 0, isPosing: false, hasAnimation: false, shownFor: 0, blendshapes: [], weights: {}, returning: null, end: null });

	useEffect(() => {
		if (!loaded) return undefined;
		const playback = playbackRef.current;
		return () => {
			playback.end?.(NOT_PLAYED);
			Object.assign(playback, { latest: playback.latest + 1, isPosing: false, returning: null, end: null });
			locomotion.reset();
		};
	}, [loaded, locomotion]);

	const playOnce = useCallback(({ action, mixer, vrm, turn }: PlayedClip) => new Promise<PoseResult>((resolve) => {
		const playback = playbackRef.current;
		// The clip they idle in fades out so the two don't average, and comes back when the pose ends.
		const idle = locomotion.action;
		const fadesIdle = fadesIdleForPose({ idle, pose: action });
		action.reset();
		action.setLoop(LoopOnce, 1);
		action.clampWhenFinished = false;
		if (fadesIdle && idle) idle.fadeOut(FADE_SECONDS);
		action.play();
		if (fadesIdle) action.fadeIn(FADE_SECONDS);
		playback.end = resolve;

		const finished = (event: { action: AnimationAction }) => {
			if (event.action !== action) return;
			mixer.removeEventListener('finished', finished);
			if (turn === playback.latest) {
				const resting = locomotion.action;
				if (fadesIdle && resting) {
					resting.stopFading();
					resting.enabled = true;
					resting.setEffectiveWeight(1);
				}
				const { heldPose } = stanceRef.current;
				if (heldPose) playback.blendshapes = heldPose.blendshapes;
				Object.assign(playback, { isPosing: false, end: null, returning: { elapsed: 0, from: captureBoneQuaternions(vrm) } });
			}
			resolve(PLAYED);
		};
		mixer.addEventListener('finished', finished);
	}), [stanceRef, locomotion]);

	const play = useCallback(async (name: string, posture: Posture = stanceRef.current.posture): Promise<PoseResult> => {
		const playback = playbackRef.current;
		const stance = stanceRef.current;
		const body = bodyRef.current;
		const pose = resolvePose(poses, name, posture);
		if (!body || !pose) return NOT_PLAYED;
		const turn = ++playback.latest;
		const hasAnimation = pose.animationUrl !== null;
		const blendshapes = pose.vrmBlendshapes ?? [];
		Object.assign(playback, { blendshapes, shownFor: 0, hasAnimation, isPosing: hasAnimation });
		if (pose.animationUrl === null) {
			await new Promise<void>((resolve) => { setTimeout(resolve, EXPRESSION_HOLD_SECONDS * 1000); });
			return PLAYED;
		}

		const clip = await loadPoseClip(pose.animationUrl, body.vrm, { hovering: hovers && pose.posture === 'standing' }).catch((error: unknown) => {
			console.error(`[useResidentPoses] could not load the pose "${pose.name}"`, error);
			return null;
		});
		if (turn !== playback.latest) return NOT_PLAYED;
		const mixer = mixerRef.current;
		if (!clip || !mixer) {
			playback.isPosing = false;
			return NOT_PLAYED;
		}
		const action = mixer.clipAction(clip);
		if (!pose.hold) return playOnce({ action, mixer, vrm: body.vrm, turn });

		playback.isPosing = false;
		action.setLoop(LoopRepeat, Infinity);
		stance.heldPose = { name: pose.name, posture: stance.posture, action, blendshapes, hipsHeight: hipsHeightOf(clip, body.vrm) };
		return PLAYED;
	}, [bodyRef, stanceRef, mixerRef, poses, hovers, playOnce]);

	const ease = useCallback((delta: number) => {
		if (!bodyRef.current) return;
		const playback = playbackRef.current;
		const { vrm, restPose } = bodyRef.current;
		const { returning } = playback;
		if (returning) {
			returning.elapsed += delta;
			const progress = Math.min(returning.elapsed / RETURN_SECONDS, 1);
			blendBoneQuaternions(vrm, returning.from, locomotion.action?.isRunning() ? null : restPose, progress);
			if (progress >= 1) playback.returning = null;
		}
		if (!playback.isPosing) playback.shownFor += delta;
		const isShown = stanceRef.current.heldPose || (playback.hasAnimation ? playback.isPosing : playback.shownFor < EXPRESSION_HOLD_SECONDS);
		easeExpressions(vrm, playback.weights, isShown ? playback.blendshapes : [], delta);
	}, [bodyRef, stanceRef, locomotion]);

	return useMemo(() => ({
		play,
		ease,
		get isPosing() { return playbackRef.current.isPosing; },
		get isReturning() { return playbackRef.current.returning !== null; },
	}), [play, ease]);
}
