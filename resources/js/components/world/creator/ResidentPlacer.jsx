import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Ray, Raycaster } from 'three';
import useCanvasClick, { canvasPointer } from '../../../hooks/world/useCanvasClick.js';
import { placementAlong } from '../residents/residentPlacement.js';

const raycaster = new Raycaster();

/**
 * Carries a resident under the cursor for the creator. They stay at the last
 * spot they can stand on, and a click drops them there. Unless dropped, they
 * go back to where they were picked up from when this unmounts.
 */
export default function ResidentPlacer({ residentId, live, onPlace }) {
	const { residentCommands, collisionWorld, navigation } = live;
	const { camera, gl } = useThree();
	const carry = useRef(null);
	const pointer = useRef(null);
	const lastRay = useRef(new Ray());

	useEffect(() => {
		const registry = residentCommands.current;
		const carried = { origin: registry.get(residentId).carry(), spot: null, isDropped: false };
		carry.current = carried;
		return () => {
			const commands = registry.get(residentId);
			if (!carried.isDropped) commands?.teleport(carried.origin.position, carried.origin.facing);
			commands?.release();
		};
	}, [residentCommands, residentId]);

	useEffect(() => {
		const pointerMove = (event) => {
			if (event.buttons === 0) pointer.current = canvasPointer(gl.domElement, event);
		};
		window.addEventListener('pointermove', pointerMove);
		return () => window.removeEventListener('pointermove', pointerMove);
	}, [gl]);

	useCanvasClick(() => {
		const carried = carry.current;
		if (!carried?.spot) return;
		carried.isDropped = true;
		onPlace(carried.spot, carried.origin);
	});

	useFrame(() => {
		const carried = carry.current;
		if (!carried || carried.isDropped || !pointer.current) return;
		raycaster.setFromCamera(pointer.current, camera);
		const { ray } = raycaster;
		if (lastRay.current.equals(ray)) return;
		lastRay.current.copy(ray);
		const spot = placementAlong(ray, collisionWorld.current, navigation.current);
		if (!spot) return;
		carried.spot = spot;
		residentCommands.current.get(residentId)?.teleport(spot, carried.origin.facing);
	});

	return null;
}
