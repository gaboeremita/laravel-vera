import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnimationClip, Bone, Group, Object3D, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import { mixamoBaseClip, retargetBaseClip } from '../../../resources/js/utils/mixamoRetargeting.ts';
import { mixamoBaseClipFor } from '../../../resources/js/utils/poseClipCache.ts';
import { bodyToWear, residentPoint, shouldLoad, shouldUnload, summarizeResidents, updateVrm, visualDetail } from '../../../resources/js/components/world/residents/residentDetail.ts';
import { createLineCache, facesPoint, voicesLine } from '../../../resources/js/components/world/audio/worldVoice.ts';
import { onSameFloor } from '../../../resources/js/components/world/navigation/worldLocation.ts';
import { fromPartial } from '../fromPartial.ts';
import type { VRM } from '@pixiv/three-vrm';
import type { RegionLayout, Resident } from '../../../resources/js/types/world.ts';
import type { WorldCollision } from '../../../resources/js/components/world/navigation/collisionCheck.ts';

function fakeFbx() {
	const root = new Group();
	const hips = new Bone(); hips.name = 'mixamorigHips'; hips.position.set(0, 100, 0);
	const spine = new Bone(); spine.name = 'mixamorigSpine'; spine.quaternion.setFromAxisAngle({ x: 0, y: 0, z: 1 }, 0.3);
	hips.add(spine); root.add(hips); root.updateMatrixWorld(true);
	root.animations = [new AnimationClip('mixamo.com', 1, [
		new QuaternionKeyframeTrack('mixamorigSpine.quaternion', [0, 1], [0, 0, 0, 1, 0, 0.7071, 0, 0.7071]),
		new VectorKeyframeTrack('mixamorigHips.position', [0, 1], [0, 100, 0, 10, 100, 0]),
	])];
	return root;
}

function fakeVrm({ metaVersion = '1', hipsY = 1 }: { metaVersion?: '0' | '1'; hipsY?: number } = {}) {
	const scene = new Group();
	const nodes = { hips: Object.assign(new Group(), { name: 'Normalized_hips' }), spine: Object.assign(new Group(), { name: 'Normalized_spine' }) };
	const named = new Map<string, Object3D>(Object.entries(nodes));
	nodes.hips.position.y = hipsY; scene.add(nodes.hips); scene.updateMatrixWorld(true);
	return fromPartial<VRM>({ scene, meta: { metaVersion }, humanoid: { getNormalizedBoneNode: (name) => named.get(name) ?? null } });
}

test('one base clip fits every VRM and is never changed by fitting it', () => {
	const base = mixamoBaseClip(fakeFbx());
	assert.ok(base);
	const before = base?.tracks.map((track) => Array.from(track.values));
	const tall = retargetBaseClip(base, fakeVrm({ hipsY: 1 }));
	const vrm0 = retargetBaseClip(base, fakeVrm({ metaVersion: '0', hipsY: 0.5 }));
	assert.deepEqual(base?.tracks.map((track) => Array.from(track.values)), before);
	assert.ok(tall && vrm0);
	const [tallSpine, tallHips] = tall.tracks;
	const [spine, hips] = vrm0.tracks;
	assert.ok(tallSpine && tallHips && spine && hips);
	assert.equal(tallSpine.name, 'Normalized_spine.quaternion');
	assert.equal(tallHips.name, 'Normalized_hips.position');
	assert.ok(Math.abs((tallHips.values[3] ?? NaN) - 0.1) < 1e-6);
	assert.ok(Math.abs((hips.values[3] ?? NaN) + 0.05) < 1e-6);
	assert.ok(Math.abs((spine.values[4] ?? NaN) + (tallSpine.values[4] ?? NaN)) < 1e-6);
});

test('a pose file is parsed once, read back from storage when it was kept, and retried after a failure', async () => {
	let loads = 0;
	const load = () => { loads += 1; return Promise.resolve(fakeFbx()); };
	const read = () => Promise.resolve(null);
	const write = () => Promise.resolve();
	const written: string[] = [];
	const first = await mixamoBaseClipFor('https://x/pose-a.fbx', { load, read, write: (url) => { written.push(url); return Promise.resolve(); } });
	const again = await mixamoBaseClipFor('https://x/pose-a.fbx', { load, read, write });
	assert.equal(loads, 1);
	assert.equal(first, again);
	assert.deepEqual(written, ['https://x/pose-a.fbx']);

	const stored = { duration: 1, motionHipsHeight: 1, tracks: [] };
	assert.equal(await mixamoBaseClipFor('https://x/pose-b.fbx', { load, read: () => Promise.resolve(stored) }), stored);
	assert.equal(loads, 1);

	await assert.rejects(mixamoBaseClipFor('https://x/pose-c.fbx', { load: () => Promise.reject(new Error('offline')), read }));
	await mixamoBaseClipFor('https://x/pose-c.fbx', { load, read, write });
	assert.equal(loads, 2);
});

test('residents who move or decide stay loaded anywhere; residents who stay put load near and unload far', () => {
	assert.equal(shouldLoad({ behavior: 'route', distance: 80 }), true);
	assert.equal(shouldLoad({ behavior: 'autonomous', distance: 80 }), true);
	assert.equal(shouldLoad({ behavior: 'stationary', distance: 80 }), false);
	assert.equal(shouldLoad({ behavior: 'stationary', distance: 20 }), true);
	assert.equal(shouldUnload({ behavior: 'stationary', distance: 50 }), true);
	assert.equal(shouldUnload({ behavior: 'stationary', distance: 40 }), false);
	assert.equal(shouldUnload({ behavior: 'roam', distance: 90 }), false);
});

test('a resident summoned out of their home region is placed and range-checked where their session puts them', () => {
	const resident = fromPartial<Resident>({ position: { x: 0, y: 2.82, z: -42.6 } });
	assert.deepEqual(residentPoint(resident, { position: { x: 0.1, y: 0, z: 10.1 } }), { x: 0.1, y: 0, z: 10.1 });
	assert.deepEqual(residentPoint(resident, null), { x: 0, y: 2.82, z: -42.6 });
	assert.deepEqual(residentPoint({ position: null }, null), { x: 0, y: 0, z: 0 });
});

test('bodies animate only in view, with hair physics up close and half the frame rate far away', () => {
	assert.deepEqual(visualDetail({ distance: 5, visible: true }), { animate: true, springBones: true, frameStride: 1 });
	assert.deepEqual(visualDetail({ distance: 15, visible: true }), { animate: true, springBones: false, frameStride: 1 });
	assert.deepEqual(visualDetail({ distance: 25, visible: true }), { animate: true, springBones: false, frameStride: 2 });
	assert.equal(visualDetail({ distance: 5, visible: false }).animate, false);
	assert.equal(visualDetail({ distance: 35, visible: true }).animate, false);
	assert.deepEqual(summarizeResidents(new Map([[1, visualDetail({ distance: 5, visible: true })], [2, visualDetail({ distance: 25, visible: true })], [3, visualDetail({ distance: 5, visible: false })]])), { loaded: 3, animated: 2, springBones: 1 });
});

test('the VRM update leaves the spring bones out when asked', () => {
	const calls: string[] = [];
	const vrm = fromPartial<VRM>({ humanoid: { update: () => { calls.push('humanoid'); } }, expressionManager: { update: () => { calls.push('expressions'); } }, springBoneManager: { update: () => { calls.push('springs'); } } });
	updateVrm(vrm, 0.016, false);
	assert.deepEqual(calls, ['humanoid', 'expressions']);
	updateVrm(vrm, 0.016, true);
	assert.deepEqual(calls.slice(2), ['humanoid', 'expressions', 'springs']);
});

test('a line is voiced only for a speaker the user faces, or for a line said to the user', () => {
	const view = { x: 0, z: 0, yaw: 0 };
	assert.equal(facesPoint(view, { x: 0, z: -5 }), true);
	assert.equal(facesPoint(view, { x: 0, z: 5 }), false);
	assert.equal(facesPoint(view, { x: 5, z: 0 }), false);
	assert.equal(facesPoint({ x: 0, z: 0, yaw: Math.PI / 2 }, { x: -5, z: 0 }), true);
	assert.equal(voicesLine({ voiceEnabled: true, distance: 3, facing: false }), false);
	assert.equal(voicesLine({ voiceEnabled: true, distance: 3, facing: false, toUser: true }), true);
});

test('the line cache keeps the most recent lines and forgets the oldest', () => {
	const cache = createLineCache(2);
	const [first, second, third] = [new Blob(), new Blob(), new Blob()];
	cache.set('a', first); cache.set('b', second);
	assert.equal(cache.get('a'), first);
	cache.set('c', third);
	assert.equal(cache.get('b'), null);
	assert.equal(cache.get('a'), first);
	assert.equal(cache.get('c'), third);
});

test('two points share a floor by height, and a world without floors is one floor', () => {
	const layout = fromPartial<RegionLayout>({ floors: [{ id: 'street', minY: -1, maxY: 3 }, { id: 'basement', minY: -6, maxY: -1 }] });
	const at = (y: number) => ({ x: 0, y, z: 0 });
	assert.equal(onSameFloor(layout, at(0), at(2)), true);
	assert.equal(onSameFloor(layout, at(0), at(-4)), false);
	assert.equal(onSameFloor(fromPartial<RegionLayout>({ floors: [] }), at(0), at(-4)), true);
	assert.equal(onSameFloor(layout, null, at(-4)), true);
});

test('a resident wears their low-detail model beyond 18 m and their full one again inside 15 m', async () => {
	const { wantsLod } = await import('../../../resources/js/components/world/residents/residentDetail.ts');
	assert.equal(wantsLod({ hasLod: true, distance: 17, wearingLod: false }), false);
	assert.equal(wantsLod({ hasLod: true, distance: 19, wearingLod: false }), true);
	assert.equal(wantsLod({ hasLod: true, distance: 16, wearingLod: true }), true);
	assert.equal(wantsLod({ hasLod: true, distance: 14, wearingLod: true }), false);
	assert.equal(wantsLod({ hasLod: false, distance: 40, wearingLod: false }), false);
});

test('far from the user a resident decides every one to two minutes and a conversation waits 30 s between lines', async () => {
	const { decisionPace, isFar, turnGap } = await import('../../../resources/js/components/world/residents/residentDetail.ts');
	const user = { x: 0, y: 0, z: 0 };
	assert.equal(isFar({ x: 29, y: 0, z: 0 }, user), false);
	assert.equal(isFar({ x: 31, y: 0, z: 0 }, user), true);
	assert.equal(isFar(null, user), false);
	assert.deepEqual(decisionPace({ min: 30, max: 60 }, true), { min: 60, max: 120 });
	assert.deepEqual(decisionPace({ min: 30, max: 60 }, false), { min: 30, max: 60 });
	assert.equal(decisionPace(null, false), null);
	assert.equal(turnGap(5000, true), 30000);
	assert.equal(turnGap(5000, false), 5000);
});

test('more than 60 m from the user a resident is idle', async () => {
	const { isIdle } = await import('../../../resources/js/components/world/residents/residentDetail.ts');
	const user = { x: 0, y: 0, z: 0 };
	assert.equal(isIdle({ x: 59, y: 0, z: 0 }, user), false);
	assert.equal(isIdle({ x: 60, y: 0, z: 0 }, user), false);
	assert.equal(isIdle({ x: 0, y: 0, z: 61 }, user), true);
	assert.equal(isIdle(null, user), false);
	assert.equal(isIdle({ x: 61, y: 0, z: 0 }, undefined), false);
});

test('a grid without any ground is neither kept nor restored', async () => {
	const { createNavigationGrid } = await import('../../../resources/js/components/world/navigation/worldNavigation.ts');
	const options = { bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, minY: -1, maxY: 1 };
	const empty = createNavigationGrid(fromPartial<WorldCollision>({}), options);
	assert.equal(empty.hasGround, false);
	const restored = createNavigationGrid(fromPartial<WorldCollision>({}), options);
	assert.equal(restored.restore(empty.snapshot()), false);
	const ground = empty.snapshot();
	ground.heights = Float32Array.of(0);
	ground.columnStart.fill(1, 1);
	assert.equal(restored.restore(ground), true);
	assert.equal(restored.hasGround, true);
});

test('a chunk shows in full up close, dissolves over the last 6 m, and is gone past its draw distance or 60 m', async () => {
	const { fullDetailShare, isWithinDrawDistance } = await import('../../../resources/js/components/world/environment/drawDistance.ts');
	assert.equal(fullDetailShare(10), 1);
	assert.equal(fullDetailShare(54), 1);
	assert.equal(fullDetailShare(57), 0.5);
	assert.equal(fullDetailShare(60), 0);
	assert.equal(fullDetailShare(12, 15), 0.5);
	assert.equal(fullDetailShare(57, 500), 0.5);
	assert.equal(isWithinDrawDistance(60), true);
	assert.equal(isWithinDrawDistance(61), false);
});

test('chunks swap to their low-detail version with distance and back to full for the floor maps', async () => {
	const { BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } = await import('three');
	const { BACKDROP_LAYER, DEFAULT_CAMERA_FAR, prepareDrawDistance, showFullDetail, updateDrawDistance } = await import('../../../resources/js/components/world/environment/drawDistance.ts');
	const shared = new MeshBasicMaterial();
	const root = new Group();
	const block = new Group();
	block.userData.drawDistance = 40;
	const building = new Mesh(new BoxGeometry(10, 10, 10), shared);
	const crude = new Mesh(new BoxGeometry(10, 10, 10), shared);
	crude.userData.lowDetail = true;
	block.add(building, crude);
	const interior = new Group();
	interior.userData.drawDistance = 15;
	interior.position.x = 200;
	const counter = new Mesh(new BoxGeometry(2, 1, 1), shared);
	interior.add(counter);
	const sky = new Mesh(new BoxGeometry(400, 100, 400), new MeshBasicMaterial());
	sky.userData.backdrop = true;
	root.add(block, interior, sky);

	const detail = prepareDrawDistance(root);
	assert.equal(detail.chunks.length, 2);
	assert.notEqual(building.material, shared);
	assert.notEqual(counter.material, building.material);
	assert.equal(sky.layers.isEnabled(BACKDROP_LAYER), true);
	assert.equal(sky.layers.isEnabled(0), false);
	assert.ok(detail.cameraFar > DEFAULT_CAMERA_FAR);
	assert.ok((detail.backdropFar ?? 0) >= 400);

	updateDrawDistance(detail, new Vector3(0, 0, 10));
	assert.deepEqual([building.visible, crude.visible, counter.visible], [true, false, false]);
	updateDrawDistance(detail, new Vector3(0, 0, 42));
	assert.deepEqual([building.visible, crude.visible], [true, true]);
	const share = detail.chunks[0]?.share.value ?? 0;
	assert.ok(share > 0 && share < 1);
	updateDrawDistance(detail, new Vector3(0, 0, 80));
	assert.deepEqual([building.visible, crude.visible], [false, true]);
	updateDrawDistance(detail, new Vector3(200, 0, 5));
	assert.equal(counter.visible, true);

	showFullDetail(detail);
	assert.deepEqual([building.visible, crude.visible, counter.visible], [true, false, true]);
});

test('a world file without draw distance marks keeps the camera reach it always had', async () => {
	const { BoxGeometry, Group, Mesh, MeshBasicMaterial } = await import('three');
	const { DEFAULT_CAMERA_FAR, prepareDrawDistance } = await import('../../../resources/js/components/world/environment/drawDistance.ts');
	const root = new Group();
	const material = new MeshBasicMaterial();
	const ground = new Mesh(new BoxGeometry(300, 1, 300), material);
	root.add(ground);
	const detail = prepareDrawDistance(root);
	assert.deepEqual(detail.chunks, []);
	assert.equal(detail.cameraFar, DEFAULT_CAMERA_FAR);
	assert.equal(detail.backdropFar, null);
	assert.equal(ground.material, material);
});

test('a resident wears the model file their distance from the user asks for', () => {
	const assistant = { vrmUrl: 'full.vrm', vrmLodUrl: 'low.vrm' };
	const stationary = (distance: number, current: string | null = null) => bodyToWear({ assistant, behavior: 'stationary', distance, current });
	assert.equal(stationary(5), 'full.vrm');
	assert.equal(stationary(25), 'low.vrm');
	assert.equal(stationary(40), null);
	assert.equal(stationary(40, 'low.vrm'), 'low.vrm');
	assert.equal(stationary(50, 'low.vrm'), null);
	assert.equal(bodyToWear({ assistant, behavior: 'route', distance: 50 }), 'low.vrm');
});

test('a resident keeps the model they wear until they are clearly past the line', () => {
	const assistant = { vrmUrl: 'full.vrm', vrmLodUrl: 'low.vrm' };
	assert.equal(bodyToWear({ assistant, behavior: 'route', distance: 17, current: 'low.vrm' }), 'low.vrm');
	assert.equal(bodyToWear({ assistant, behavior: 'route', distance: 17, current: 'full.vrm' }), 'full.vrm');
	assert.equal(bodyToWear({ assistant: { vrmUrl: 'full.vrm', vrmLodUrl: null }, behavior: 'route', distance: 50 }), 'full.vrm');
	assert.equal(bodyToWear({ assistant: { vrmUrl: null, vrmLodUrl: null }, behavior: 'route', distance: 5 }), null);
});
