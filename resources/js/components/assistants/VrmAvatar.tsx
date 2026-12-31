import { useRef, useEffect, useEffectEvent, useCallback, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AnimationMixer, LoopOnce, LoopRepeat, MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { AnimationAction, AnimationClip } from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import type { VRM, VRMExpressionManager, VRMHumanBoneName } from '@pixiv/three-vrm';
import veraAvatar from '../../../images/vera-avatar.png';
import defaultFloor from '../../../images/avatar-background-default-floor.png';
import defaultSurroundings from '../../../images/avatar-background-default-surroundings.png';
import useAvatarBackground from '../../hooks/useAvatarBackground.ts';
import type { ExpressionWeight } from '../../types/assistants.ts';
import { createHologram, findOrnaments, moveOrnaments } from '../../utils/hologram.ts';
import type { BodyEffect, Ornament } from '../../utils/hologram.ts';
import { hoverBob } from '../../utils/hover.ts';
import { loadPoseClip } from '../../utils/poseClipCache.ts';
import { applyStance, blendStances, captureStance, relaxArms } from '../../utils/boneQuaternions.ts';
import type { Stance } from '../../utils/boneQuaternions.ts';
import { facingForward } from '../../utils/facing.ts';
import { EXPRESSION_HOLD_SECONDS, easeExpressions } from '../../utils/vrmExpressions.ts';
import { createVrmLoader } from '../../utils/vrmLoader.ts';
import AvatarBackground from './AvatarBackground.tsx';

export interface VrmAvatarProps {
	vrmUrl: string;
	hovers?: boolean;
	shimmers?: boolean;
	emotion: string;
	blendshapes?: ExpressionWeight[];
	poseBlendshapes?: ExpressionWeight[];
	poseAnimationUrl?: string | null;
	poseTriggerId?: number | string | null;
	defaultPoseBlendshapes?: ExpressionWeight[];
	defaultPoseAnimationUrl?: string | null;
	assistantId?: number | string | null;
	conversationId?: number | string | null;
}

interface VrmSceneProps extends Required<Omit<VrmAvatarProps, 'assistantId' | 'conversationId'>> {
	onLoaded: () => void;
	onError: () => void;
}

interface Blink {
	phase: 'waiting' | 'closing' | 'opening';
	elapsed: number;
	gap: number;
}

/** The move of the body into an animation or out to its rest pose. `target` is where the last frame was heading. */
interface PoseBlend {
	active: boolean;
	mode: 'in' | 'out' | null;
	elapsed: number;
	resumingDefault?: boolean;
	target?: Stance | null;
}

const POSE_BLEND_SECONDS = 0.6;
/** A Mixamo pose of a single frame lasts about 0.033 s, so it is held like an expression; real animations are longer than this. */
const STATIC_CLIP_SECONDS = 0.5;
const EYE_LINE_FROM_TOP = 0.28;

const BLINK_CLOSE_SECONDS = 0.08;
const BLINK_OPEN_SECONDS = 0.07;
const MIN_BLINK_GAP_SECONDS = 2;
const MAX_BLINK_GAP_SECONDS = 6;

/**
 * Crops at the tops of the legs with the eyes EYE_LINE_FROM_TOP down the frame, so
 * every model gets the same composition. The frame is centred on the head, because
 * the bounding box varies with hair and ornaments. A model without eye bones gives
 * its eye height as the look-at offset from the head bone. `updateMatrixWorld` makes
 * the bone positions current after the model was turned.
 */
function frameModel(vrm: VRM, camera: PerspectiveCamera) {
	vrm.scene.updateMatrixWorld(true);
	const positionOf = (name: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(name)?.getWorldPosition(new Vector3());
	const center = positionOf('head');
	const leftLeg = positionOf('leftUpperLeg');
	const rightLeg = positionOf('rightUpperLeg');
	if (!center || !leftLeg || !rightLeg) throw new Error('The model has no head or legs');
	const eyeY = positionOf('leftEye')?.y ?? center.y + (vrm.lookAt?.offsetFromHeadBone.y ?? 0);
	const frameBottom = (leftLeg.y + rightLeg.y) / 2;
	const frameHeight = (eyeY - frameBottom) / (1 - EYE_LINE_FROM_TOP);
	const frameCenterY = frameBottom + frameHeight / 2;
	const fov = (camera.fov * Math.PI) / 180;
	const distance = (frameHeight / 2) / Math.tan(fov / 2) * 1.1;
	camera.position.set(center.x, frameCenterY, center.z + distance);
	camera.lookAt(center.x, frameCenterY, center.z);
}

/** Moves the blink on by `delta`. `blink` holds its phase and is updated. */
function advanceBlink(blink: Blink, expressionManager: VRMExpressionManager | undefined, delta: number) {
	blink.elapsed += delta;
	const enter = (phase: Blink['phase']) => {
		blink.phase = phase;
		blink.elapsed = 0;
	};
	if (blink.phase === 'waiting') {
		if (blink.elapsed >= blink.gap) enter('closing');
	} else if (blink.phase === 'closing') {
		const closed = Math.min(blink.elapsed / BLINK_CLOSE_SECONDS, 1);
		expressionManager?.setValue('blink', closed);
		if (closed >= 1) enter('opening');
	} else {
		const closed = Math.max(1 - blink.elapsed / BLINK_OPEN_SECONDS, 0);
		expressionManager?.setValue('blink', closed);
		if (closed <= 0) {
			enter('waiting');
			blink.gap = MIN_BLINK_GAP_SECONDS + Math.random() * (MAX_BLINK_GAP_SECONDS - MIN_BLINK_GAP_SECONDS);
		}
	}
}

function VrmScene({ vrmUrl, hovers, shimmers, emotion, blendshapes, poseBlendshapes, poseAnimationUrl, poseTriggerId, defaultPoseBlendshapes, defaultPoseAnimationUrl, onLoaded, onError }: VrmSceneProps) {
	const { scene, camera, gl } = useThree();
	const vrmRef = useRef<VRM | null>(null);
	const ornamentsRef = useRef<Ornament[]>([]);
	const hologramRef = useRef<BodyEffect | null>(null);
	const currentWeightsRef = useRef<Record<string, number>>({});
	const blinkRef = useRef<Blink>({ phase: 'waiting', elapsed: 0, gap: 3 });
	const swayElapsedRef = useRef(0);
	const lastEmotionRef = useRef(emotion);
	const expressionHoldRef = useRef(0);
	const lastPoseTriggerRef = useRef(poseTriggerId);
	const poseExpressionHoldRef = useRef(0);
	const mixerRef = useRef<AnimationMixer | null>(null);
	const poseActionRef = useRef<AnimationAction | null>(null);
	const posePlayingRef = useRef(false);
	const loadedPoseTriggerRef = useRef<number | string | null>(null);
	const restPoseRef = useRef<Stance | null>(null);
	const poseBlendRef = useRef<PoseBlend>({ active: false, mode: null, elapsed: 0 });
	const poseBlendFromRef = useRef<Stance | null>(null);
	const poseClipDurationRef = useRef(0);
	const poseHoldRemainingRef = useRef(0);
	const pendingPoseTransitionRef = useRef<(() => void) | null>(null);

	// The default pose's animation loops whenever no triggered pose plays. The ref
	// gives the loader the latest URL once the model has loaded.
	const defaultActionRef = useRef<AnimationAction | null>(null);
	const defaultLoopActiveRef = useRef(false);
	const loadedDefaultUrlRef = useRef<string | null>(null);
	const defaultPoseAnimationUrlRef = useRef(defaultPoseAnimationUrl);
	useEffect(() => {
		defaultPoseAnimationUrlRef.current = defaultPoseAnimationUrl;
	}, [defaultPoseAnimationUrl]);

	// 'finished' only fires for actions that play once, so it always means a
	// triggered pose has ended.
	const ensureMixer = useCallback((vrm: VRM) => {
		if (mixerRef.current) return mixerRef.current;

		const mixer = new AnimationMixer(vrm.scene);
		mixer.addEventListener('finished', (event) => {
			const startTransition = () => {
				poseBlendFromRef.current = captureStance(vrm);
				event.action.stop();

				if (defaultActionRef.current && defaultPoseAnimationUrlRef.current) {
					defaultActionRef.current.reset().play();
					defaultLoopActiveRef.current = true;
					poseBlendRef.current = { active: true, mode: 'in', elapsed: 0, resumingDefault: true };
				} else {
					poseBlendRef.current = { active: true, mode: 'out', elapsed: 0 };
				}
			};

			// The action of a held static pose keeps running, so the mixer holds its last frame.
			if (poseClipDurationRef.current < STATIC_CLIP_SECONDS) {
				poseHoldRemainingRef.current = EXPRESSION_HOLD_SECONDS;
				pendingPoseTransitionRef.current = startTransition;
			} else {
				startTransition();
			}
		});
		mixerRef.current = mixer;
		return mixer;
	}, []);

	const startDefaultLoop = useCallback(
		async (vrm: VRM, url: string) => {
			if (loadedDefaultUrlRef.current === url) return;

			let clip: AnimationClip | null = null;
			try {
				clip = await loadPoseClip(url, vrm, { hovering: hovers });
			} catch (error) {
				console.error('[VrmAvatar] default pose animation load error:', error);
			}

			if (!clip || defaultPoseAnimationUrlRef.current !== url || vrmRef.current !== vrm) return;

			loadedDefaultUrlRef.current = url;
			const mixer = ensureMixer(vrm);

			// While a triggered pose plays, the loop is only prepared, since two actions
			// on the same bones add up. The 'finished' handler starts it. Until that
			// pose's file has loaded, the previous loop still moves the body.
			const takesOverNow = !posePlayingRef.current || defaultLoopActiveRef.current;
			if (takesOverNow) {
				poseBlendFromRef.current = captureStance(vrm);
			}

			defaultActionRef.current?.stop();
			const action = mixer.clipAction(facingForward(clip, vrm));
			action.setLoop(LoopRepeat, Infinity);
			defaultActionRef.current = action;

			if (takesOverNow) {
				action.play();
				defaultLoopActiveRef.current = true;
				poseBlendRef.current = { active: true, mode: 'in', elapsed: 0, resumingDefault: true };
			}
		},
		[ensureMixer, hovers]
	);

	const notifyLoaded = useEffectEvent(() => onLoaded());
	const notifyError = useEffectEvent(() => onError());
	const startDefaultLoopOnLoad = useEffectEvent((vrm: VRM, url: string) => startDefaultLoop(vrm, url));
	const readPoseAnimationUrl = useEffectEvent(() => poseAnimationUrl);

	useEffect(() => {
		let cancelled = false;
		const loader = createVrmLoader(gl);

		loader.load(
			vrmUrl,
			(gltf) => {
				if (cancelled) {
					VRMUtils.deepDispose(gltf.scene);
					return;
				}
				const vrm = gltf.userData.vrm as VRM;
				VRMUtils.rotateVRM0(vrm);
				vrmRef.current = vrm;
				scene.add(vrm.scene);
				ornamentsRef.current = findOrnaments(vrm.scene);
				hologramRef.current = shimmers ? createHologram(vrm) : null;

				relaxArms(vrm);
				restPoseRef.current = captureStance(vrm);

				if (defaultPoseAnimationUrlRef.current) {
					void startDefaultLoopOnLoad(vrm, defaultPoseAnimationUrlRef.current);
				}

				if (camera instanceof PerspectiveCamera) frameModel(vrm, camera);

				notifyLoaded();
			},
			undefined,
			(error) => {
				if (!cancelled) {
					console.error('VRM load error:', error);
					notifyError();
				}
			}
		);

		return () => {
			cancelled = true;

			// Another assistant's model can load without a remount, so it starts from a clean state.
			mixerRef.current?.stopAllAction();
			mixerRef.current = null;
			poseActionRef.current = null;
			posePlayingRef.current = false;
			loadedPoseTriggerRef.current = null;
			restPoseRef.current = null;
			poseBlendFromRef.current = null;
			poseBlendRef.current = { active: false, mode: null, elapsed: 0 };
			poseClipDurationRef.current = 0;
			poseHoldRemainingRef.current = 0;
			pendingPoseTransitionRef.current = null;
			defaultActionRef.current = null;
			defaultLoopActiveRef.current = false;
			loadedDefaultUrlRef.current = null;

			hologramRef.current?.dispose();
			hologramRef.current = null;
			ornamentsRef.current = [];
			if (vrmRef.current) {
				scene.remove(vrmRef.current.scene);
				VRMUtils.deepDispose(vrmRef.current.scene);
				vrmRef.current = null;
			}
		};
	}, [vrmUrl, gl, scene, camera, shimmers]);

	// Follows a default pose added, changed or removed after the model has loaded.
	useEffect(() => {
		const vrm = vrmRef.current;
		if (!vrm) return;

		if (defaultPoseAnimationUrl) {
			void startDefaultLoop(vrm, defaultPoseAnimationUrl);
			return;
		}

		loadedDefaultUrlRef.current = null;
		if (defaultActionRef.current) {
			if (defaultLoopActiveRef.current) {
				poseBlendFromRef.current = captureStance(vrm);
				poseBlendRef.current = { active: true, mode: 'out', elapsed: 0 };
			}
			defaultActionRef.current.stop();
			defaultActionRef.current = null;
			defaultLoopActiveRef.current = false;
		}
	}, [defaultPoseAnimationUrl, startDefaultLoop]);

	useEffect(() => {
		const poseUrl = readPoseAnimationUrl();
		if (!poseTriggerId || !poseUrl || !vrmRef.current) return;
		if (loadedPoseTriggerRef.current === poseTriggerId) return;
		loadedPoseTriggerRef.current = poseTriggerId;

		// Set before the file loads, so the head sway stops as soon as the pose is triggered.
		posePlayingRef.current = true;
		poseHoldRemainingRef.current = 0;
		pendingPoseTransitionRef.current = null;

		let cancelled = false;

		const loadAndPlay = async () => {
			const vrm = vrmRef.current;
			if (!vrm) return;

			let clip: AnimationClip | null = null;
			try {
				clip = await loadPoseClip(poseUrl, vrm, { hovering: hovers });
			} catch (error) {
				console.error('[VrmAvatar] pose animation load error:', error);
			}

			if (cancelled || !clip) {
				if (!cancelled) posePlayingRef.current = false;
				return;
			}

			const mixer = ensureMixer(vrm);

			// Captured first, because stopping an action puts the bones back at rest.
			poseBlendFromRef.current = captureStance(vrm);
			defaultActionRef.current?.stop();
			defaultLoopActiveRef.current = false;
			poseActionRef.current?.stop();
			poseBlendRef.current = { active: true, mode: 'in', elapsed: 0, resumingDefault: false };

			poseClipDurationRef.current = clip.duration;
			const action = mixer.clipAction(clip);
			action.setLoop(LoopOnce, 1);
			action.clampWhenFinished = true;
			action.reset().play();
			poseActionRef.current = action;
			posePlayingRef.current = true;
		};

		void loadAndPlay();

		return () => {
			cancelled = true;
		};
	}, [poseTriggerId, ensureMixer, hovers]);

	useFrame((state, delta) => {
		if (!vrmRef.current) return;
		const vrm = vrmRef.current;
		vrm.scene.position.y = hovers ? hoverBob(state.clock.elapsedTime) : 0;

		// An emotion or a pose holds its expression for a while, then the face returns to neutral.
		if (emotion !== lastEmotionRef.current) {
			lastEmotionRef.current = emotion;
			expressionHoldRef.current = 0;
		} else {
			expressionHoldRef.current += delta;
		}
		const expressionActive = expressionHoldRef.current < EXPRESSION_HOLD_SECONDS;

		if (poseTriggerId !== lastPoseTriggerRef.current) {
			lastPoseTriggerRef.current = poseTriggerId;
			poseExpressionHoldRef.current = 0;
		} else {
			poseExpressionHoldRef.current += delta;
		}
		// With a body animation, the expression lasts as long as the body moves.
		const poseExpressionActive = poseAnimationUrl ? posePlayingRef.current : poseExpressionHoldRef.current < EXPRESSION_HOLD_SECONDS;

		const emotionTargets = expressionActive ? blendshapes : [];
		const poseTargets = poseExpressionActive && poseBlendshapes.length > 0 ? poseBlendshapes : defaultPoseBlendshapes;
		easeExpressions(vrm, currentWeightsRef.current, [...emotionTargets, ...poseTargets], delta);
		advanceBlink(blinkRef.current, vrm.expressionManager, delta);

		// The sway's clock stops while an animation moves the head, so it resumes where it was.
		const headBone = vrm.humanoid.getNormalizedBoneNode('head');
		if (headBone && !posePlayingRef.current && !defaultLoopActiveRef.current) {
			swayElapsedRef.current += delta;
			headBone.rotation.y = Math.sin(swayElapsedRef.current * 0.6) * 0.03;
			headBone.rotation.z = Math.sin(swayElapsedRef.current * 0.4) * 0.015;
		}

		if (poseHoldRemainingRef.current > 0) {
			poseHoldRemainingRef.current -= delta;
			if (poseHoldRemainingRef.current <= 0) {
				poseHoldRemainingRef.current = 0;
				const transition = pendingPoseTransitionRef.current;
				pendingPoseTransitionRef.current = null;
				transition?.();
			}
		}

		// The mixer only writes a bone when its animation moves it, so each bone
		// goes back to where the animation left it before the blend.
		if (poseBlendRef.current.target) applyStance(vrm, poseBlendRef.current.target);
		mixerRef.current?.update(delta);

		// Blends from the captured pose into the animation, or out to the rest pose.
		const blend = poseBlendRef.current;
		if (blend.active && poseBlendFromRef.current) {
			blend.elapsed += delta;
			const t = Math.min(blend.elapsed / POSE_BLEND_SECONDS, 1);

			blend.target = blend.mode === 'in' ? captureStance(vrm) : restPoseRef.current;
			if (blend.target) blendStances(vrm, poseBlendFromRef.current, blend.target, MathUtils.smoothstep(t, 0, 1));

			if (t >= 1) {
				blend.active = false;
				blend.target = null;
				if (blend.mode === 'out') {
					posePlayingRef.current = false;
				} else if (blend.mode === 'in' && blend.resumingDefault) {
					posePlayingRef.current = false;
				}
				blend.mode = null;
			}
		}
		moveOrnaments(ornamentsRef.current, state.clock.elapsedTime);
		hologramRef.current?.update(state.clock.elapsedTime, delta);
		vrm.update(delta);
	});

	return null;
}

export default function VrmAvatar({ vrmUrl, hovers = false, shimmers = false, emotion, blendshapes = [], poseBlendshapes = [], poseAnimationUrl = null, poseTriggerId = null, defaultPoseBlendshapes = [], defaultPoseAnimationUrl = null, assistantId = null, conversationId = null }: VrmAvatarProps) {
	const [isLoading, setIsLoading] = useState(true);
	const [loadError, setLoadError] = useState(false);
	const [syncedUrl, setSyncedUrl] = useState(vrmUrl);
	const { background } = useAvatarBackground(assistantId, conversationId, !!(assistantId && conversationId));

	if (syncedUrl !== vrmUrl) {
		setSyncedUrl(vrmUrl);
		setIsLoading(true);
		setLoadError(false);
	}

	if (loadError) {
		return (
			<img
				src={veraAvatar}
				alt="avatar"
				className="w-full h-full object-contain"
			/>
		);
	}

	const floorUrl = background?.floor_url || defaultFloor;
	const surroundingsUrl = background?.surroundings_url || defaultSurroundings;

	return (
		<div className="relative w-full h-full">
			{isLoading && (
				<div className="absolute inset-0 flex items-center justify-center z-10">
					<span className="text-fg-3 text-[0.65rem] tracking-[0.1em]">LOADING...</span>
				</div>
			)}
			<Canvas
				camera={{ position: [0, 1.4, 1.2], fov: 30, near: 0.01, far: 20 }}
				gl={{ alpha: true }}
				style={{ background: 'transparent', width: '100%', height: '100%' }}
			>
				<ambientLight intensity={0.6} />
				<directionalLight position={[0, 2, 2]} intensity={1} />
				<AvatarBackground floorUrl={floorUrl} surroundingsUrl={surroundingsUrl} />
				<VrmScene
					vrmUrl={vrmUrl}
					hovers={hovers}
					shimmers={shimmers}
					emotion={emotion}
					blendshapes={blendshapes}
					poseBlendshapes={poseBlendshapes}
					poseAnimationUrl={poseAnimationUrl}
					poseTriggerId={poseTriggerId}
					defaultPoseBlendshapes={defaultPoseBlendshapes}
					defaultPoseAnimationUrl={defaultPoseAnimationUrl}
					onLoaded={() => setIsLoading(false)}
					onError={() => {
						setIsLoading(false);
						setLoadError(true);
					}}
				/>
			</Canvas>
		</div>
	);
}
