import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';
import type { Camera } from 'three';
import { bodyPoses } from '../../../utils/clipBody.ts';
import { moveOrnaments } from '../../../utils/hologram.ts';
import { hoverOffset } from '../../../utils/hover.ts';
import useResidentBody from '../../../hooks/world/useResidentBody.ts';
import useResidentClips from '../../../hooks/world/useResidentClips.ts';
import useResidentCommands from '../../../hooks/world/useResidentCommands.ts';
import useResidentPoses from '../../../hooks/world/useResidentPoses.ts';
import useResidentVoice from '../../../hooks/world/useResidentVoice.ts';
import { isWithinDrawDistance } from '../environment/drawDistance.ts';
import { createStuckCheck } from '../navigation/stuckCheck.ts';
import { onSameFloor } from '../navigation/worldLocation.ts';
import { IDLE_DISTANCE, updateVrm, visualDetail } from './residentDetail.ts';
import { createLocomotion } from './residentLocomotion.ts';
import { checkWater, createStance, isResting, letGoOfSpot, settleOnSpot, stepPlacement, swimHeight } from './residentStance.ts';
import { advanceRoute, reroute } from './routeFollowing.ts';
import { findWorldMotionPose } from './worldMotionPoses.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { ResidentBody } from '../../../hooks/world/useResidentBody.ts';
import type { Posture } from '../../../types/assistants.ts';
import type { ActionResult, BodyPlacement, RegionLayout, Resident } from '../../../types/world.ts';
import type { WorldCollision } from '../navigation/collisionCheck.ts';
import type { VisualDetail } from './residentDetail.ts';
import type { ResidentStance } from './residentStance.ts';
import type { ResidentClip } from './worldMotionPoses.ts';

const FLOAT_RATE = 3;
const MAX_VISUAL_DELTA = 1;
const VIEW_SPHERE_HEIGHT = 0.9;
const VIEW_SPHERE_RADIUS = 1.2;
const TALK_CLIPS: Partial<Record<Posture, ResidentClip['name']>> = { standing: 'talk', sitting: 'talkSitting' };

function createView() {
	return { frustum: new Frustum(), matrix: new Matrix4(), sphere: new Sphere(new Vector3(), VIEW_SPHERE_RADIUS), pendingDelta: 0, frame: 0, hadSprings: false };
}

interface AnimatedFrame {
	elapsed: number;
	delta: number;
	detail: VisualDetail;
}

interface ResidentControllerProps {
	resident: Resident;
	layout: RegionLayout;
	savedState?: BodyPlacement | null;
	live: LiveWorld;
	collisionWorld: WorldCollision;
	isPaused: boolean;
	isChatting: boolean;
	shimmerColor?: number | null;
	onVoice: (seconds: number) => void;
}

/**
 * One resident in the world. Each frame works out where their body goes and
 * how it is held, in an order where every step builds on the one before, and
 * then animates as much of it as can be seen.
 */
export default function ResidentController({ resident, layout, savedState = null, live, collisionWorld, isPaused, isChatting, shimmerColor = null, onVoice }: ResidentControllerProps) {
	const { assistant } = resident;
	const { playerState, navigation, occupiedSpots, residentDetails } = live;
	const poses = useMemo(() => bodyPoses(assistant.poses, assistant.body), [assistant.poses, assistant.body]);
	const stanceRef = useRef(createStance());
	const viewRef = useRef(createView());
	const [locomotion] = useState(createLocomotion);
	const [stuckCheck] = useState(createStuckCheck);

	const { bodyRef, loaded } = useResidentBody({ resident, layout, savedState, poses, stanceRef, live, collisionWorld, shimmerColor });
	const { mixerRef, clipsRef } = useResidentClips({ loaded, bodyRef, assistant, poses });
	const posing = useResidentPoses({ loaded, bodyRef, stanceRef, mixerRef, locomotion, poses, hovers: assistant.hovers === true });
	useResidentVoice({ loaded, residentId: resident.id, bodyRef, stanceRef, live, onVoice });
	useResidentCommands({ loaded, resident, bodyRef, stanceRef, clipsRef, posing, stuckCheck, greetingPose: findWorldMotionPose(poses, 'greeting'), live, collisionWorld, isChatting });

	const endRoute = (stance: ResidentStance, result: ActionResult) => {
		const { route } = stance;
		stance.route = null;
		route?.resolve(result);
	};

	const leaveWalls = (stance: ResidentStance, position: Vector3, elapsed: number) => {
		if (stance.placement || stance.isSwimming || stance.isCarried || isResting(stance)) {
			stuckCheck.pause();
			return;
		}
		const free = stuckCheck.freePlace({ position, now: elapsed, collisionWorld, navigation: navigation.current });
		if (!free) return;
		position.set(free.x, free.y, free.z);
		if (stance.spot) letGoOfSpot(stance);
		if (stance.route && !reroute(stance.route, { grid: navigation.current, position, isSwimming: stance.isSwimming, elapsed })) {
			endRoute(stance, { outcome: 'failed', reason: 'got stuck in a wall' });
		}
	};

	const animate = (body: ResidentBody, { elapsed, delta, detail }: AnimatedFrame) => {
		const view = viewRef.current;
		view.pendingDelta = Math.min(view.pendingDelta + delta, MAX_VISUAL_DELTA);
		view.frame += 1;
		if (!detail.animate || view.frame % detail.frameStride !== 0) return;
		const visualDelta = view.pendingDelta;
		view.pendingDelta = 0;
		mixerRef.current?.update(visualDelta);
		posing.ease(visualDelta);
		moveOrnaments(body.ornaments, elapsed);
		body.hologram?.update(elapsed, visualDelta);
		body.shimmer?.update(elapsed, visualDelta);
		// Springs left still while out of range would snap on the first frame back, so they start again from rest.
		if (detail.springBones && !view.hadSprings) body.vrm.springBoneManager?.reset();
		view.hadSprings = detail.springBones;
		updateVrm(body.vrm, visualDelta, detail.springBones);
	};

	const isInView = (camera: Camera, position: Vector3) => {
		const { matrix, frustum, sphere } = viewRef.current;
		matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
		frustum.setFromProjectionMatrix(matrix);
		sphere.center.set(position.x, position.y + VIEW_SPHERE_HEIGHT, position.z);
		return frustum.intersectsSphere(sphere);
	};

	useFrame(({ clock, camera }, delta) => {
		const body = bodyRef.current;
		if (!body) return;
		const stance = stanceRef.current;
		const clips = clipsRef.current;
		const elapsed = clock.elapsedTime;
		const { group } = body;
		const { position } = group;
		const user = playerState.current?.footPosition ?? null;

		position.y -= stance.floatOffset;
		checkWater(stance, position, collisionWorld, locomotion.isAtEdge);
		stepPlacement(stance, group, delta);

		const isTalking = performance.now() / 1000 < stance.talkingUntil && !posing.isPosing;
		const talkClip = TALK_CLIPS[stance.posture];
		const talking = isTalking && talkClip ? clips.get(talkClip) : undefined;
		const held = stance.heldPose?.posture === stance.posture ? stance.heldPose : undefined;
		const resting = clips.get(stance.posture);
		settleOnSpot(stance, group, { postureHips: resting?.hipsHeight, idleHips: talking?.hipsHeight ?? held?.hipsHeight, occupiedSpots: occupiedSpots.current, residentId: resident.id });
		leaveWalls(stance, position, elapsed);

		if (stance.route) {
			const result = advanceRoute(stance.route, { grid: navigation.current, position, facing: group.rotation.y, isSwimming: stance.isSwimming, isWalking: locomotion.isWalking, elapsed });
			if (result) endRoute(stance, result);
		}
		const distance = user ? Math.hypot(user.x - position.x, user.y - position.y, user.z - position.z) : Infinity;
		const isFree = !stance.route && !stance.spot && !stance.placement && !stance.isCarried;
		const roams = resident.behavior === 'roam' && isFree && !isPaused && !isChatting && distance <= IDLE_DISTANCE && onSameFloor(layout, user, position);
		if (roams || stance.route?.moving) stance.heldPose = null;
		const idle = talking ?? (stance.heldPose ? held : undefined) ?? resting ?? clips.get('standing');
		locomotion.step({
			group, stance, clips, collisionWorld, elapsed, delta, roams, isChatting, user,
			idleAction: idle?.action ?? null,
			isPosing: posing.isPosing,
			isReturning: posing.isReturning,
		});

		const isSwimmingAlong = locomotion.action !== null && locomotion.action === clips.get('swim')?.action;
		const floatingClip = isSwimmingAlong ? 'swim' : locomotion.isAtEdge ? 'swimToEdge' : 'swimming';
		const hover = assistant.hovers === true && stance.posture === 'standing' ? hoverOffset(elapsed) : 0;
		const height = stance.isSwimming
			? swimHeight({ groundY: position.y, waterSurface: stance.water.surface, hipsHeight: clips.get(floatingClip)?.hipsHeight, isMoving: isSwimmingAlong })
			: hover;
		stance.floatOffset += (height - stance.floatOffset) * Math.min(1, delta * FLOAT_RATE);
		position.y += stance.floatOffset;

		group.visible = isWithinDrawDistance(distance);
		const detail = visualDetail({ distance, visible: group.visible && isInView(camera, position) });
		residentDetails.current.set(resident.id, detail);
		animate(body, { elapsed, delta, detail });
	});

	return null;
}
