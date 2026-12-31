import { useThree } from '@react-three/fiber';
import { Raycaster } from 'three';
import useCanvasClick, { canvasPointer } from '../../../hooks/world/useCanvasClick.ts';
import { pickResident } from './residentPick.ts';
import type { ScreenPoint } from '../../../hooks/world/useCreatorResidents.ts';
import type { LiveWorld } from '../../../hooks/world/useLiveWorld.ts';

const raycaster = new Raycaster();

interface ResidentClickPickerProps {
	residentPositions: LiveWorld['residentPositions'];
	onResidentClick: (residentId: number, point: ScreenPoint) => void;
}

/** Reports a click on a resident, with where on screen it landed. */
export default function ResidentClickPicker({ residentPositions, onResidentClick }: ResidentClickPickerProps) {
	const { camera, gl } = useThree();

	useCanvasClick((event) => {
		raycaster.setFromCamera(canvasPointer(gl.domElement, event), camera);
		const residentId = pickResident(raycaster.ray.origin, raycaster.ray.direction, residentPositions.current);
		if (residentId !== null) onResidentClick(residentId, { x: event.clientX, y: event.clientY });
	});

	return null;
}
