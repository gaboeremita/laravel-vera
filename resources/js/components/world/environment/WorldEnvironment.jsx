import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { VRMUtils } from '@pixiv/three-vrm';
import { WorldCollision } from '../navigation/collisionCheck.js';
import { prepareDrawDistance } from './drawDistance.js';
import { createGltfLoader } from '../../../utils/vrmLoader.js';

export default function WorldEnvironment({ url, blockingObjectIds, onReady, onError }) {
	const { scene, gl } = useThree();

	useEffect(() => {
		let disposed = false;
		let loadedAsset = null;
		let collisionWorld = null;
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
