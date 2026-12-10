import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AudioListener } from 'three';
import { STORES, floorMapCacheKey, navigationCacheKey, readCached, writeCached } from '../../utils/worldCache.js';
import { blockingObjectIds } from '../../utils/world/activityResponses.js';
import { freezeClock, resumeClock } from './pauseClock.js';
import BackdropRenderer from './environment/BackdropRenderer.jsx';
import EnvironmentDetail from './environment/EnvironmentDetail.jsx';
import PerformanceProbe from './environment/PerformanceProbe.jsx';
import WorldEnvironment from './environment/WorldEnvironment.jsx';
import { DEFAULT_CAMERA_FAR } from './environment/drawDistance.js';
import { floorBounds } from './map/worldMapProjection.js';
import { environmentBounds, renderFloorMaps } from './navigation/floorMaps.js';
import { NAVIGATION_VERSION, createNavigationGrid } from './navigation/worldNavigation.js';

/**
 * Pausing freezes the scene clock, which freezes everything the frame loop
 * drives, and suspends positional voices mid-line.
 */
function PauseController({ paused, audioListener }) {
	const clock = useThree((state) => state.clock);
	const wasPaused = useRef(false);

	useLayoutEffect(() => {
		const context = audioListener.current?.context;
		if (paused) {
			wasPaused.current = true;
			freezeClock(clock);
			if (context?.state === 'running') void context.suspend();
			return;
		}
		if (!wasPaused.current) return;
		wasPaused.current = false;
		resumeClock(clock);
		if (context?.state === 'suspended') void context.resume();
	}, [paused, audioListener, clock]);

	return null;
}

function CameraAudioListener({ listenerRef }) {
	const { camera } = useThree();

	useEffect(() => {
		const listener = new AudioListener();
		camera.add(listener);
		listenerRef.current = listener;
		return () => {
			camera.remove(listener);
			listenerRef.current = null;
		};
	}, [camera, listenerRef]);

	return null;
}

function CameraReach({ far }) {
	const get = useThree((state) => state.get);

	useEffect(() => {
		const { camera } = get();
		camera.far = far;
		camera.updateProjectionMatrix();
		return () => {
			camera.far = DEFAULT_CAMERA_FAR;
			camera.updateProjectionMatrix();
		};
	}, [get, far]);

	return null;
}

const FLOOR_MAP_VERSION = 3;

/** Renders each floor's map once per world file; later visits read the kept images. */
function FloorMapRenderer({ layout, environment, fileUrl, onRendered }) {
	const { gl, scene } = useThree();

	useEffect(() => {
		let cancelled = false;
		let urls = [];
		let idle = null;
		const key = floorMapCacheKey(fileUrl, layout, FLOOR_MAP_VERSION);
		const show = (maps) => {
			const shown = maps.map((map) => ({ ...map, url: URL.createObjectURL(map.blob) }));
			urls = shown.map((map) => map.url);
			if (cancelled) urls.forEach((url) => URL.revokeObjectURL(url));
			else onRendered(shown);
		};
		const render = async () => {
			const maps = await renderFloorMaps({ renderer: gl, scene, layout, environmentRoot: environment.root, detail: environment.detail, fallbackGroundY: environment.spawnPosition.y });
			if (key && maps.length > 0 && !cancelled && !environment.collisionWorld.disposed) void writeCached(STORES.floorMaps, key, maps);
			show(maps);
		};
		void (key ? readCached(STORES.floorMaps, key) : Promise.resolve(null)).then((kept) => {
			if (cancelled) return;
			if (kept) {
				show(kept);
				return;
			}
			idle = window.requestIdleCallback
				? window.requestIdleCallback(() => { void render(); }, { timeout: 8000 })
				: window.setTimeout(() => { void render(); }, 3000);
		});
		return () => {
			cancelled = true;
			if (idle !== null) {
				if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
				else window.clearTimeout(idle);
			}
			urls.forEach((url) => URL.revokeObjectURL(url));
		};
	}, [environment, fileUrl, gl, scene, layout, onRendered]);

	return null;
}

const NAVIGATION_BUILD_BUDGET_MS = 4;

function navigationOptions(layout, environment) {
	const bounds = floorBounds(layout, null) ?? environmentBounds(environment.root);
	if (!bounds) return null;
	const floors = layout?.floors ?? [];
	const zones = layout?.zones ?? [];
	const ranges = floors.length ? floors : zones;
	return {
		bounds,
		minY: ranges.length ? Math.min(...ranges.map((range) => range.minY)) : environment.spawnPosition.y - 5,
		maxY: ranges.length ? Math.max(...ranges.map((range) => range.maxY)) : environment.spawnPosition.y + 10,
	};
}

/**
 * Builds the walkable grid a few milliseconds per frame so loading never
 * stalls, once per world file; later visits read the kept grid.
 */
function NavigationBuilder({ layout, environment, fileUrl, navigationRef }) {
	useEffect(() => {
		const options = navigationOptions(layout, environment);
		if (!options) return undefined;
		const grid = createNavigationGrid(environment.collisionWorld, options);
		const key = navigationCacheKey(fileUrl, options, NAVIGATION_VERSION);
		let frame = null;
		let cancelled = false;
		const step = () => {
			// Collision thrown away mid-build (the world reloading) would leave a grid with no ground.
			if (cancelled || environment.collisionWorld.disposed) return;
			if (grid.build(NAVIGATION_BUILD_BUDGET_MS)) {
				if (environment.collisionWorld.disposed) return;
				navigationRef.current = grid;
				if (key && grid.hasGround) void writeCached(STORES.navigation, key, grid.snapshot());
				return;
			}
			frame = requestAnimationFrame(step);
		};
		void (key ? readCached(STORES.navigation, key) : Promise.resolve(null)).then((kept) => {
			if (cancelled) return;
			if (grid.restore(kept)) {
				navigationRef.current = grid;
				return;
			}
			frame = requestAnimationFrame(step);
		});
		return () => {
			cancelled = true;
			cancelAnimationFrame(frame);
			navigationRef.current = null;
		};
	}, [layout, environment, fileUrl, navigationRef]);

	return null;
}

/**
 * The region around the player, in its canvas: what it looks like, the ground
 * to walk on, and the sound and time it runs on. `children` draws what moves
 * in it, and is called with the environment once that has loaded.
 */
export default function WorldScene({ world, live, objectStates, paused, statsRef, onReady, onError, onFloorMaps, children }) {
	const { audioListener, collisionWorld: collisionWorldRef, navigation, playerState, residentDetails } = live;
	const { layout, environmentUrl } = world;
	const [environment, setEnvironment] = useState(null);
	const blockingIds = useMemo(() => [...blockingObjectIds(world.activityTerms)], [world.activityTerms]);

	const handleReady = useCallback((loadedEnvironment) => {
		collisionWorldRef.current = loadedEnvironment.collisionWorld;
		setEnvironment(loadedEnvironment);
		onReady();
	}, [onReady, collisionWorldRef]);

	useEffect(() => {
		environment?.collisionWorld.setPassableObjects(Object.keys(objectStates).filter((objectId) => objectStates[objectId]?.passable));
	}, [environment, objectStates]);

	return (
		<Canvas camera={{ position: [0, 1.6, 4], fov: 70, near: 0.01, far: DEFAULT_CAMERA_FAR }} className="h-full w-full bg-black">
			<color attach="background" args={['#050913']} />
			<ambientLight intensity={0.7} />
			<directionalLight position={[4, 8, 4]} intensity={2} />
			<CameraAudioListener listenerRef={audioListener} />
			<PauseController paused={paused} audioListener={audioListener} />
			<WorldEnvironment url={environmentUrl} blockingObjectIds={blockingIds} onReady={handleReady} onError={onError} />
			{environment && (
				<>
					{children(environment)}
					<CameraReach far={environment.detail.cameraFar} />
					{environment.detail.backdropFar !== null && <BackdropRenderer far={environment.detail.backdropFar} />}
					<EnvironmentDetail root={environment.root} detail={environment.detail} layout={layout} playerState={playerState} />
					<PerformanceProbe statsRef={statsRef} residentDetails={residentDetails} />
					<NavigationBuilder layout={layout} environment={environment} fileUrl={environmentUrl} navigationRef={navigation} />
					<FloorMapRenderer layout={layout} environment={environment} fileUrl={environmentUrl} onRendered={onFloorMaps} />
				</>
			)}
		</Canvas>
	);
}
