import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group } from 'three';
import type { RefObject } from 'react';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { VRMUtils } from '@pixiv/three-vrm';
import type { VRM } from '@pixiv/three-vrm';
import type { BodyPlacement, RegionLayout, Resident, ResidentPose } from '../../types/world.ts';
import type { BoneQuaternions } from '../../utils/boneQuaternions.ts';
import type { LoadedBody } from '../../utils/clipBody.ts';
import type { BodyEffect, Ornament } from '../../utils/hologram.ts';
import type { WorldCollision } from '../../components/world/navigation/collisionCheck.ts';
import type { CurrentPlacement, ResidentStance } from '../../components/world/residents/residentStance.ts';
import type { LiveWorld } from './useLiveWorld.ts';
import { carriesClips } from '../../utils/assistantBody.ts';
import { captureBoneQuaternions, relaxArms } from '../../utils/boneQuaternions.ts';
import { clipBodyFrom, clipNameOf } from '../../utils/clipBody.ts';
import { createFaintShimmer, createHologram, findOrnaments } from '../../utils/hologram.ts';
import { createGltfLoader, createVrmLoader } from '../../utils/vrmLoader.ts';
import { bodyToWear, residentPoint } from '../../components/world/residents/residentDetail.ts';
import { modelYaw } from '../../components/world/residents/residentMotion.ts';
import { describeStance, leaveBody, restoreStance } from '../../components/world/residents/residentStance.ts';
import { defaultPoseFor } from '../../components/world/residents/worldMotionPoses.ts';

/** A resident's loaded model, in the group that moves it. A resident who shimmers has a hologram, and any other can get a faint shimmer. */
export interface ResidentBody {
	vrm: LoadedBody;
	group: Group;
	restPose: BoneQuaternions;
	ornaments: Ornament[];
	hologram: BodyEffect | null;
	shimmer: BodyEffect | null;
}

type SavedState = BodyPlacement | null | undefined;

interface ResidentBodyOptions {
	resident: Resident;
	layout: RegionLayout | null | undefined;
	savedState: SavedState;
	poses: ResidentPose[];
	stanceRef: RefObject<ResidentStance>;
	live: LiveWorld;
	collisionWorld: WorldCollision;
	shimmerColor: number | null;
}

/**
 * A resident's body in the scene, in `bodyRef`: loaded while the user is near
 * enough, in low detail at a distance, and unloaded when they are far from
 * somebody who stays put. A body loaded again takes over where and how the
 * last one was, unless the session has placed the resident elsewhere since.
 */
export default function useResidentBody({ resident, layout, savedState, poses, stanceRef, live, collisionWorld, shimmerColor }: ResidentBodyOptions): { bodyRef: RefObject<ResidentBody | null>; loaded: boolean } {
	const { assistant, behavior } = resident;
	const { playerState, residentPositions, residentDetails, occupiedSpots } = live;
	const { scene, gl } = useThree();
	const bodyRef = useRef<ResidentBody | null>(null);
	const wornUrl = useRef<string | null>(null);
	const [bodyUrl, setBodyUrl] = useState<string | null>(null);
	const [loaded, setLoaded] = useState(false);
	const [lastBody, setLastBody] = useState<{ savedState: SavedState; state: CurrentPlacement } | null>(null);
	const startState = lastBody && lastBody.savedState === savedState ? lastBody.state : savedState;
	const { x, y, z } = residentPoint(resident, savedState);
	const spawn = useMemo(() => collisionWorld.findSpawn({ x, y, z }), [collisionWorld, x, y, z]);
	const startPoint = startState?.position ?? spawn;

	useFrame(() => {
		const user = playerState.current?.footPosition;
		const place = bodyRef.current?.group.position ?? startPoint;
		if (!user || !spawn || !place) return;
		const next = bodyToWear({ assistant, behavior, distance: Math.hypot(user.x - place.x, user.y - place.y, user.z - place.z), current: wornUrl.current });
		if (next === wornUrl.current) return;
		wornUrl.current = next;
		setBodyUrl(next);
	});

	useEffect(() => {
		if (!spawn) console.warn(`No walkable spawn was found for resident ${resident.id}.`);
	}, [spawn, resident.id]);

	useEffect(() => {
		if (!loaded && spawn && startPoint && assistant.vrmUrl) residentPositions.current.set(resident.id, startPoint);
	}, [loaded, spawn, startPoint, resident.id, assistant.vrmUrl, residentPositions]);

	const build = useEffectEvent((gltf: GLTF): ResidentBody => {
		const ownsClips = carriesClips(assistant.body);
		const vrm = ownsClips ? clipBodyFrom(gltf, clipNameOf(defaultPoseFor(poses, 'standing')?.animationUrl ?? null)) : gltf.userData.vrm as VRM;
		vrm.scene.rotation.y = modelYaw(vrm.meta?.metaVersion);
		const group = new Group();
		group.add(vrm.scene);
		if (startPoint) group.position.set(startPoint.x, startPoint.y, startPoint.z);
		group.rotation.y = startState?.rotation?.y ?? resident.rotation?.y ?? 0;
		restoreStance(stanceRef.current, startState, { layout, collisionWorld, occupiedSpots: occupiedSpots.current, residentId: resident.id });
		relaxArms(vrm);
		return { vrm, group, restPose: captureBoneQuaternions(vrm), ornaments: findOrnaments(vrm.scene), hologram: assistant.shimmers ? createHologram(vrm) : null, shimmer: null };
	});
	const rememberBody = useEffectEvent((group: Group) => setLastBody({ savedState, state: describeStance(stanceRef.current, group) }));

	useEffect(() => {
		const stance = stanceRef.current;
		const positions = residentPositions.current;
		const details = residentDetails.current;
		return () => {
			leaveBody(stance, 'the user left');
			positions.delete(resident.id);
			details.delete(resident.id);
		};
	}, [stanceRef, residentPositions, residentDetails, resident.id]);

	useEffect(() => {
		if (!bodyUrl) return undefined;
		const stance = stanceRef.current;
		const details = residentDetails.current;
		let cancelled = false;
		let body: ResidentBody | null = null;
		const loader = carriesClips(assistant.body) ? createGltfLoader(gl) : createVrmLoader(gl);
		loader.load(bodyUrl, (gltf) => {
			if (cancelled) {
				VRMUtils.deepDispose(gltf.scene);
				return;
			}
			body = build(gltf);
			bodyRef.current = body;
			scene.add(body.group);
			residentPositions.current.set(resident.id, body.group.position);
			setLoaded(true);
		}, undefined, (error) => console.error(`[useResidentBody] could not load resident ${resident.id}'s model`, error));
		return () => {
			cancelled = true;
			if (!body) return;
			rememberBody(body.group);
			leaveBody(stance, 'their model changed');
			bodyRef.current = null;
			body.hologram?.dispose();
			scene.remove(body.group);
			VRMUtils.deepDispose(body.group);
			details.delete(resident.id);
			setLoaded(false);
		};
	}, [bodyUrl, assistant.body, resident.id, gl, scene, stanceRef, residentPositions, residentDetails]);

	useEffect(() => {
		const body = bodyRef.current;
		if (!loaded || !body || !shimmerColor || assistant.shimmers) return undefined;
		const shimmer = createFaintShimmer(body.vrm, shimmerColor);
		body.shimmer = shimmer;
		return () => {
			shimmer.dispose();
			body.shimmer = null;
		};
	}, [loaded, shimmerColor, assistant.shimmers]);

	return { bodyRef, loaded };
}
