import { useEffect, useEffectEvent } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector2 } from 'three';
import { CLICK_SLOP } from '../../components/world/residents/residentPick.ts';

/** Where a pointer event is on the canvas, from -1 to 1 on both axes, as a raycaster takes it. */
export function canvasPointer(canvas: HTMLCanvasElement, event: MouseEvent): Vector2 {
	const { left, top, width, height } = canvas.getBoundingClientRect();
	return new Vector2(((event.clientX - left) / width) * 2 - 1, -((event.clientY - top) / height) * 2 + 1);
}

/** Runs `onClick` for a plain click in the world. A press dragged further than CLICK_SLOP turns the camera instead. */
export default function useCanvasClick(onClick: (event: PointerEvent) => void): void {
	const canvas = useThree((state) => state.gl.domElement);
	const click = useEffectEvent(onClick);

	useEffect(() => {
		let pressedAt: { x: number; y: number } | null = null;
		const pointerDown = (event: PointerEvent) => {
			pressedAt = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
		};
		const pointerUp = (event: PointerEvent) => {
			if (!pressedAt || event.button !== 0) return;
			const dragged = Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y);
			pressedAt = null;
			if (dragged <= CLICK_SLOP) click(event);
		};
		canvas.addEventListener('pointerdown', pointerDown);
		canvas.addEventListener('pointerup', pointerUp);
		return () => {
			canvas.removeEventListener('pointerdown', pointerDown);
			canvas.removeEventListener('pointerup', pointerUp);
		};
	}, [canvas]);
}
