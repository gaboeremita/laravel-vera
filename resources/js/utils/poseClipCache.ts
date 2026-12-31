import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import type { VRMAnimation } from '@pixiv/three-vrm-animation';
import type { VRM } from '@pixiv/three-vrm';
import type { AnimationClip, Group } from 'three';
import { clipNameOf } from './clipBody.ts';
import type { LoadedBody } from './clipBody.ts';
import { withHeldLegs } from './hover.ts';
import { mixamoBaseClip, retargetBaseClip } from './mixamoRetargeting.ts';
import type { MixamoBaseClip } from './mixamoRetargeting.ts';
import { STORES, readCached, writeCached } from './worldCache.ts';

interface ClipSource {
	load?: (url: string) => Promise<Group>;
	read?: (url: string) => Promise<MixamoBaseClip | null>;
	write?: (url: string, base: MixamoBaseClip) => Promise<void>;
}

const baseClips = new Map<string, Promise<MixamoBaseClip | null>>();
const vrmAnimations = new Map<string, Promise<VRMAnimation | null>>();
const readStored = (url: string) => readCached<MixamoBaseClip>(STORES.poseClips, url);
const writeStored = (url: string, base: MixamoBaseClip) => writeCached(STORES.poseClips, url, base);

/**
 * The model-independent part of a Mixamo FBX pose, parsed once per file per
 * session and kept between visits, keyed by the file's URL (a replaced file
 * gets a new URL).
 */
export function mixamoBaseClipFor(url: string, { load = (fileUrl) => new FBXLoader().loadAsync(fileUrl), read = readStored, write = writeStored }: ClipSource = {}): Promise<MixamoBaseClip | null> {
	const cached = baseClips.get(url);
	if (cached) return cached;

	const pending = (async () => {
		const stored = await read(url);
		if (stored) return stored;
		const base = mixamoBaseClip(await load(url));
		if (base) void write(url, base);
		return base;
	})();
	pending.catch(() => baseClips.delete(url));
	baseClips.set(url, pending);
	return pending;
}

/**
 * A pose's animation clip fitted to one body: the body's own clip for a clip URL, otherwise from a Mixamo FBX or a VRM
 * animation file; `hovering` holds a VRM's legs in their modelled pose.
 */
export async function loadPoseClip(url: string, body: LoadedBody, { hovering = false }: { hovering?: boolean } = {}): Promise<AnimationClip | null> {
	const clipName = clipNameOf(url);
	if (clipName !== null) return 'clips' in body ? body.clips.get(clipName) ?? null : null;
	if (!body.humanoid) return null;
	const clip = await fittedClip(url, body);
	return clip && hovering ? withHeldLegs(clip, body) : clip;
}

async function fittedClip(url: string, vrm: VRM): Promise<AnimationClip | null> {
	if (url.toLowerCase().endsWith('.fbx')) {
		const base = await mixamoBaseClipFor(url);
		return base ? retargetBaseClip(base, vrm) : null;
	}

	const vrmAnimation = await vrmAnimationFor(url);
	return vrmAnimation ? createVRMAnimationClip(vrmAnimation, vrm) : null;
}

function vrmAnimationFor(url: string): Promise<VRMAnimation | null> {
	const cached = vrmAnimations.get(url);
	if (cached) return cached;

	const loader = new GLTFLoader();
	loader.register((parser) => new VRMAnimationLoaderPlugin(parser));
	const pending = loader.loadAsync(url).then((gltf) => (gltf.userData.vrmAnimations as VRMAnimation[] | undefined)?.[0] ?? null);
	pending.catch(() => vrmAnimations.delete(url));
	vrmAnimations.set(url, pending);
	return pending;
}
