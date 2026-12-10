import { useCallback, useEffect, useMemo, useRef } from 'react';
import { LoopOnce, LoopRepeat } from 'three';
import { blendBoneQuaternions, captureBoneQuaternions } from '../../utils/boneQuaternions.js';
import { loadPoseClip } from '../../utils/poseClipCache.js';
import { EXPRESSION_HOLD_SECONDS, easeExpressions } from '../../utils/vrmExpressions.js';
import { fadesIdleForPose } from '../../components/world/residents/residentMotion.js';
import { resolvePose } from '../../components/world/residents/worldMotionPoses.js';
import { hipsHeightOf } from './useResidentClips.js';

// Longer than the portrait's blend: a resident is seen whole, where a quick return to standing looks like a jerk.
const RETURN_SECONDS = 0.6;
const FADE_SECONDS = 0.25;
const NOT_PLAYED = { played: false };
const PLAYED = { played: true };

/**
 * Plays the poses a resident is asked to strike over whatever their body is
 * doing. One that is held becomes what they idle in (`stance.heldPose`); any
 * other plays once and eases back. The expression that goes with a pose lasts
 * as long as it does, or a moment when the pose has no animation.
 */
export default function useResidentPoses({ loaded, bodyRef, stanceRef, mixerRef, locomotion, poses, hovers }) {
	const playbackRef = useRef({ latest: 0, isPosing: false, hasAnimation: false, shownFor: 0, blendshapes: [], weights: {}, returning: null, end: null });

	useEffect(() => {
		if (!loaded) return undefined;
		const playback = playbackRef.current;
		return () => {
			playback.end?.(NOT_PLAYED);
			Object.assign(playback, { latest: playback.latest + 1, isPosing: false, returning: null, end: null });
			locomotion.reset();
		};
	}, [loaded, locomotion]);

	const playOnce = useCallback((action, turn) => new Promise((resolve) => {
		const playback = playbackRef.current;
		const mixer = mixerRef.current;
		const { vrm } = bodyRef.current;
		// The clip they idle in fades out so the two don't average, and comes back when the pose ends.
		const idle = locomotion.action;
		const fadesIdle = fadesIdleForPose({ idle, pose: action });
		action.reset();
		action.setLoop(LoopOnce, 1);
		action.clampWhenFinished = false;
		if (fadesIdle) idle.fadeOut(FADE_SECONDS);
		action.play();
		if (fadesIdle) action.fadeIn(FADE_SECONDS);
		playback.end = resolve;

		const finished = (event) => {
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
	}), [bodyRef, stanceRef, mixerRef, locomotion]);

	/** Strikes a pose in the posture the resident is in, and resolves to whether it played once it is over. */
	const play = useCallback(async (name, posture = stanceRef.current.posture) => {
		const playback = playbackRef.current;
		const stance = stanceRef.current;
		const body = bodyRef.current;
		const pose = body && resolvePose(poses, name, posture);
		if (!pose) return NOT_PLAYED;
		const turn = ++playback.latest;
		const hasAnimation = Boolean(pose.animationUrl);
		const blendshapes = pose.vrmBlendshapes ?? [];
		Object.assign(playback, { blendshapes, shownFor: 0, hasAnimation, isPosing: hasAnimation });
		if (!hasAnimation) {
			await new Promise((resolve) => { setTimeout(resolve, EXPRESSION_HOLD_SECONDS * 1000); });
			return PLAYED;
		}

		const clip = await loadPoseClip(pose.animationUrl, body.vrm, { hovering: hovers && pose.posture === 'standing' }).catch((error) => {
			console.error(`[useResidentPoses] could not load the pose "${pose.name}"`, error);
			return null;
		});
		if (turn !== playback.latest) return NOT_PLAYED;
		if (!clip || !mixerRef.current) {
			playback.isPosing = false;
			return NOT_PLAYED;
		}
		const action = mixerRef.current.clipAction(clip);
		if (!pose.hold) return playOnce(action, turn);

		playback.isPosing = false;
		action.setLoop(LoopRepeat, Infinity);
		stance.heldPose = { name: pose.name, posture: stance.posture, action, blendshapes, hipsHeight: hipsHeightOf(clip, body.vrm) };
		return PLAYED;
	}, [bodyRef, stanceRef, mixerRef, poses, hovers, playOnce]);

	/** Eases the body out of a pose that ended, and the face toward the expression that goes with the current one. */
	const ease = useCallback((delta) => {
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
