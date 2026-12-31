import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Light, Object3D, Vector3 } from 'three';
import { PLAYER_EYE_HEIGHT } from '../navigation/collisionCheck.ts';
import { floorAt } from '../navigation/worldLocation.ts';
import { LIGHT_BUDGET, nearestLights, visibleFromFloor } from './worldLighting.ts';
import { updateDrawDistance } from './drawDistance.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';
import type { RegionLayout } from '../../../types/world.ts';
import type { DrawDetail } from './drawDistance.ts';

const UPDATE_SECONDS = 0.3;

/** The lights of a region, with where each one is, and what the file tags with the floors it can be seen from. */
interface SwitchedParts {
	lights: Light[];
	positions: Vector3[];
	tagged: Object3D[];
	elapsed: number;
}

interface EnvironmentDetailProps {
	root: Object3D;
	detail: DrawDetail;
	layout: RegionLayout;
	playerState: LiveWorld['playerState'];
}

/** Ambient and hemisphere lights light everything alike, wherever they are. */
const isPlacedLight = (node: Object3D): node is Light => 'isLight' in node && !('isAmbientLight' in node) && !('isHemisphereLight' in node);

/**
 * Keeps the environment cheap to draw: only the lights nearest the user are
 * lit, groups the world file tags with the floors they can be seen from
 * are hidden from every other floor, and chunks are drawn in full only
 * within the draw distance.
 */
export default function EnvironmentDetail({ root, detail, layout, playerState }: EnvironmentDetailProps) {
	const { camera } = useThree();
	const parts = useRef<SwitchedParts>({ lights: [], positions: [], tagged: [], elapsed: UPDATE_SECONDS });

	useEffect(() => {
		const lights: Light[] = [];
		const tagged: Object3D[] = [];
		root.updateMatrixWorld(true);
		root.traverse((node) => {
			if (isPlacedLight(node)) lights.push(node);
			if (Array.isArray(node.userData?.visibleFrom)) tagged.push(node);
		});
		parts.current = { lights, positions: lights.map((light) => light.getWorldPosition(light.position.clone())), tagged, elapsed: UPDATE_SECONDS };
		return () => {
			for (const node of [...lights, ...tagged]) node.visible = true;
		};
	}, [root]);

	useFrame((_, delta) => {
		updateDrawDistance(detail, camera.position);
		const current = parts.current;
		current.elapsed += delta;
		if (current.elapsed < UPDATE_SECONDS) return;
		current.elapsed = 0;
		const foot = playerState?.current?.footPosition ?? { x: camera.position.x, y: camera.position.y - PLAYER_EYE_HEIGHT, z: camera.position.z };

		if (current.lights.length > LIGHT_BUDGET) {
			const lit = new Set(nearestLights(current.positions, foot));
			current.lights.forEach((light, index) => { light.visible = lit.has(index); });
		}

		const floorId = floorAt(layout, foot.y)?.id ?? null;
		// eslint-disable-next-line react-hooks/immutability
		for (const node of current.tagged) node.visible = visibleFromFloor(node.userData.visibleFrom, floorId);
	});

	return null;
}
