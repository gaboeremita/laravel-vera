import { useThree } from '@react-three/fiber';
import { Raycaster } from 'three';
import useCanvasClick, { canvasPointer } from '../../../hooks/world/useCanvasClick.js';
import { pickResident } from './residentPick.js';

const raycaster = new Raycaster();

/** Reports a click on a resident, with where on screen it landed. */
export default function ResidentClickPicker({ residentPositions, onResidentClick }) {
	const { camera, gl } = useThree();

	useCanvasClick((event) => {
		raycaster.setFromCamera(canvasPointer(gl.domElement, event), camera);
		const residentId = pickResident(raycaster.ray.origin, raycaster.ray.direction, residentPositions.current);
		if (residentId !== null) onResidentClick(residentId, { x: event.clientX, y: event.clientY });
	});

	return null;
}
