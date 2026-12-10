import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three';

const FADE_SECONDS = 0.4;

/**
 * The backdrop is part of a cylinder. Its arc is as wide as a 3:2 image is at this
 * height, so a generated image maps on without stretching. The camera looks toward
 * -Z, which in a cylinder is the angle π, so the arc is centred there.
 */
const BACKDROP_RADIUS = 3;
const BACKDROP_HEIGHT = 3;
const BACKDROP_ARC = (BACKDROP_HEIGHT * 1.5) / BACKDROP_RADIUS;
const BACKDROP_START = Math.PI - BACKDROP_ARC / 2;
const FLOOR_SIZE = BACKDROP_RADIUS * 2;

async function loadTexture(url) {
	const texture = await new TextureLoader().loadAsync(url);
	texture.colorSpace = SRGBColorSpace;
	return texture;
}

/** An image seen from inside a cylinder is mirrored, so it is flipped back. */
async function loadBackdropTexture(url) {
	const texture = await loadTexture(url);
	texture.wrapS = RepeatWrapping;
	texture.repeat.x = -1;
	texture.offset.x = 1;
	return texture;
}

function FloorAndBackdrop({ textures, ref }) {
	return (
		<group ref={ref}>
			<mesh rotation={[-Math.PI / 2, 0, 0]}>
				<planeGeometry args={[FLOOR_SIZE, FLOOR_SIZE]} />
				<meshBasicMaterial map={textures.floor} transparent opacity={0} />
			</mesh>
			<mesh position={[0, BACKDROP_HEIGHT / 2, 0]}>
				<cylinderGeometry args={[BACKDROP_RADIUS, BACKDROP_RADIUS, BACKDROP_HEIGHT, 32, 1, true, BACKDROP_START, BACKDROP_ARC]} />
				<meshBasicMaterial map={textures.backdrop} transparent opacity={0} side={BackSide} />
			</mesh>
		</group>
	);
}

function setOpacity(group, opacity) {
	group.current?.children.forEach((mesh) => { mesh.material.opacity = opacity; });
}

/** The floor and the curved backdrop behind the avatar. A new pair fades in over the old one once it has loaded. */
export default function AvatarBackground({ floorUrl, surroundingsUrl }) {
	const [{ active, incoming }, setPairs] = useState({ active: null, incoming: null });
	const activeGroup = useRef(null);
	const incomingGroup = useRef(null);
	const fadeElapsed = useRef(0);

	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			try {
				const [floor, backdrop] = await Promise.all([loadTexture(floorUrl), loadBackdropTexture(surroundingsUrl)]);
				if (cancelled) return;
				fadeElapsed.current = 0;
				setPairs((pairs) => ({ active: pairs.active, incoming: { floor, backdrop, key: `${floorUrl}|${surroundingsUrl}` } }));
			} catch (error) {
				console.error('[AvatarBackground] texture load failed', error);
			}
		};
		void load();

		return () => {
			cancelled = true;
		};
	}, [floorUrl, surroundingsUrl]);

	useEffect(() => () => {
		active?.floor.dispose();
		active?.backdrop.dispose();
	}, [active]);

	useFrame((_, delta) => {
		if (!incoming) {
			setOpacity(activeGroup, 1);
			return;
		}
		fadeElapsed.current += delta;
		const progress = Math.min(fadeElapsed.current / FADE_SECONDS, 1);
		setOpacity(activeGroup, 1 - progress);
		setOpacity(incomingGroup, progress);
		if (progress >= 1) setPairs({ active: incoming, incoming: null });
	});

	return (
		<>
			{active && <FloorAndBackdrop key={`active-${active.key}`} textures={active} ref={activeGroup} />}
			{incoming && <FloorAndBackdrop key={`incoming-${incoming.key}`} textures={incoming} ref={incomingGroup} />}
		</>
	);
}
