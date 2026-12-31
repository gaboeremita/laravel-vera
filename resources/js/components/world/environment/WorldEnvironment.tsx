import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Group } from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { WorldCollision } from '../navigation/collisionCheck.ts';
import { prepareDrawDistance } from './drawDistance.ts';
import { createGltfLoader } from '../../../utils/vrmLoader.ts';
import type { DrawDetail } from './drawDistance.ts';

/** A region's file in the scene, with the ground to walk on and where the player starts. */
export interface LoadedEnvironment {
	collisionWorld: WorldCollision;
	spawnPosition: Vector3;
	root: Group;
	detail: DrawDetail;
}

interface WorldEnvironmentProps {
	url: string;
	blockingObjectIds: string[];
	onReady: (environment: LoadedEnvironment) => void;
	onError: (error: unknown) => void;
}

export default function WorldEnvironment({ url, blockingObjectIds, onReady, onError }: WorldEnvironmentProps) {
	const { scene, gl } = useThree();

	useEffect(() => {
		let disposed = false;
		let loadedAsset: Group | null = null;
		let collisionWorld: WorldCollision | null = null;
		const loader = createGltfLoader(gl);

		loader.load(url, (gltf) => {
			if (disposed) { VRMUtils.deepDispose(gltf.scene); return; }
			loadedAsset = gltf.scene;
			try {
				const detail = prepareDrawDistance(loadedAsset);
				collisionWorld = new WorldCollision(loadedAsset, { blockingObjectIds });
				const center = collisionWorld.bounds.getCenter(new Vector3()).setY(0);
				const spawnPosition = collisionWorld.findSpawn(center);
				if (!spawnPosition) throw new Error('No walkable spawn with enough headroom was found in this environment.');
				scene.add(loadedAsset);
				onReady({ collisionWorld, spawnPosition, root: loadedAsset, detail });
			} catch (error) {
				onError(error);
			}
		}, undefined, (error) => {
			if (!disposed) onError(error);
		});

		return () => {
			disposed = true;
			collisionWorld?.dispose();
			if (loadedAsset) {
				scene.remove(loadedAsset);
				VRMUtils.deepDispose(loadedAsset);
			}
		};
	}, [gl, onError, onReady, scene, url, blockingObjectIds]);

	return null;
}
