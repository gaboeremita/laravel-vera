import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group } from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { carriesClips } from '../../utils/assistantBody.js';
import { captureBoneQuaternions, relaxArms } from '../../utils/boneQuaternions.js';
import { clipBodyFrom, clipNameOf } from '../../utils/clipBody.js';
import { createFaintShimmer, createHologram, findOrnaments } from '../../utils/hologram.js';
import { createGltfLoader, createVrmLoader } from '../../utils/vrmLoader.js';
import { bodyToWear, residentPoint } from '../../components/world/residents/residentDetail.js';
import { modelYaw } from '../../components/world/residents/residentMotion.js';
import { describeStance, leaveBody, restoreStance } from '../../components/world/residents/residentStance.js';
import { defaultPoseFor } from '../../components/world/residents/worldMotionPoses.js';

/**
 * A resident's body in the scene, in `bodyRef`: loaded while the user is near
 * enough, in low detail at a distance, and unloaded when they are far from
 * somebody who stays put. A body loaded again takes over where and how the
 * last one was, unless the session has placed the resident elsewhere since.
 */
export default function useResidentBody({ resident, layout, savedState, poses, stanceRef, live, collisionWorld, shimmerColor }) {
	const { assistant, behavior } = resident;
	const { playerState, residentPositions, residentDetails, occupiedSpots } = live;
	const { scene, gl } = useThree();
	const bodyRef = useRef(null);
	const wornUrl = useRef(null);
	const [bodyUrl, setBodyUrl] = useState(null);
	const [loaded, setLoaded] = useState(false);
	const [lastBody, setLastBody] = useState(null);
	const startState = lastBody?.savedState === savedState ? lastBody.state : savedState;
	const { x, y, z } = residentPoint(resident, savedState);
	const spawn = useMemo(() => collisionWorld.findSpawn({ x, y, z }), [collisionWorld, x, y, z]);
	const startPoint = startState?.position ?? spawn;

	useFrame(() => {
		const user = playerState.current?.footPosition;
		const place = bodyRef.current?.group.position ?? startPoint;
		if (!user || !spawn) return;
		const next = bodyToWear({ assistant, behavior, distance: Math.hypot(user.x - place.x, user.y - place.y, user.z - place.z), current: wornUrl.current });
		if (next === wornUrl.current) return;
		wornUrl.current = next;
		setBodyUrl(next);
	});

	useEffect(() => {
		if (!spawn) console.warn(`No walkable spawn was found for resident ${resident.id}.`);
	}, [spawn, resident.id]);

	useEffect(() => {
		if (!loaded && spawn && assistant.vrmUrl) residentPositions.current.set(resident.id, startPoint);
	}, [loaded, spawn, startPoint, resident.id, assistant.vrmUrl, residentPositions]);

	const build = useEffectEvent((gltf) => {
		const ownsClips = carriesClips(assistant.body);
		const vrm = ownsClips ? clipBodyFrom(gltf, clipNameOf(defaultPoseFor(poses, 'standing')?.animationUrl ?? null)) : gltf.userData.vrm;
		vrm.scene.rotation.y = modelYaw(vrm.meta?.metaVersion);
		const group = new Group();
		group.add(vrm.scene);
		group.position.set(startPoint.x, startPoint.y, startPoint.z);
		group.rotation.y = startState?.rotation?.y ?? resident.rotation?.y ?? 0;
		restoreStance(stanceRef.current, startState, { layout, collisionWorld, occupiedSpots: occupiedSpots.current, residentId: resident.id });
		relaxArms(vrm);
		return { vrm, group, restPose: captureBoneQuaternions(vrm), ornaments: findOrnaments(vrm.scene), hologram: assistant.shimmers ? createHologram(vrm) : null, shimmer: null };
	});
	const rememberBody = useEffectEvent((group) => setLastBody({ savedState, state: describeStance(stanceRef.current, group) }));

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
		let body = null;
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
