import { Box3, OrthographicCamera, SRGBColorSpace, Vector3, WebGLRenderTarget } from 'three';
import type { Object3D, Scene, WebGLRenderer } from 'three';
import type { RegionLayout } from '../../../types/world.ts';
import { PLAN_CUT_HEIGHT, floorBounds, floorGroundHeight } from '../map/worldMapProjection.ts';
import type { MapBounds } from '../map/worldMapProjection.ts';
import { isMesh, isWorldGeometry, showFullDetail } from '../environment/drawDistance.ts';
import type { DrawDetail } from '../environment/drawDistance.ts';

/** The picture of a floor from above. A region without floors has one map, with no floor to name. */
export interface FloorMap {
	floorId: string | null;
	name: string | null;
	bounds: MapBounds;
	blob: Blob;
}

/** A floor's map with the address its picture is shown from. */
export interface ShownFloorMap extends FloorMap {
	url: string;
}

interface FloorMapsOptions {
	renderer: WebGLRenderer;
	scene: Scene;
	layout: RegionLayout | null | undefined;
	environmentRoot: Object3D | null;
	detail?: DrawDetail | null;
	fallbackGroundY?: number;
}

const MIN_MAP_SIDE = 640;
const PIXELS_PER_METRE = 8;
const MAX_ENVIRONMENT_SPAN = 150;

/** Pixels per metre of a floor's map: 8, or more on a small floor so its longest side keeps 640 px, within what the GPU can draw. */
export function mapScale(width: number, depth: number, maxSide: number): number {
	const longest = Math.max(width, depth);
	return Math.min(Math.max(PIXELS_PER_METRE, MIN_MAP_SIDE / longest), maxSide / longest);
}

/**
 * Bounds of the environment's own geometry for worlds without zones. Very
 * large meshes (sky domes, panoramas) are skipped so the map fits the level.
 */
export function environmentBounds(root: Object3D): MapBounds | null {
	const bounds = new Box3();
	const meshBounds = new Box3();
	const size = new Vector3();
	root.traverse((node) => {
		if (!isMesh(node) || !isWorldGeometry(node)) return;
		meshBounds.setFromObject(node);
		meshBounds.getSize(size);
		if (Math.max(size.x, size.z) > MAX_ENVIRONMENT_SPAN) return;
		bounds.union(meshBounds);
	});
	if (bounds.isEmpty()) return null;
	return { minX: bounds.min.x, maxX: bounds.max.x, minZ: bounds.min.z, maxZ: bounds.max.z };
}

async function renderPlan(renderer: WebGLRenderer, scene: Scene, detail: DrawDetail | null, bounds: MapBounds, cutHeight: number) {
	const width = bounds.maxX - bounds.minX;
	const depth = bounds.maxZ - bounds.minZ;
	const scale = mapScale(width, depth, renderer.capabilities.maxTextureSize);
	const pixelWidth = Math.max(1, Math.round(width * scale));
	const pixelHeight = Math.max(1, Math.round(depth * scale));

	// The near plane at the cut height removes everything above it, without
	// renderer clipping planes, which would recompile every material's shader.
	const camera = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0.001, 20);
	camera.position.set((bounds.minX + bounds.maxX) / 2, cutHeight, (bounds.minZ + bounds.maxZ) / 2);
	camera.up.set(0, 0, -1);
	camera.lookAt(camera.position.x, cutHeight - 10, camera.position.z);
	camera.updateMatrixWorld();

	const target = new WebGLRenderTarget(pixelWidth, pixelHeight);
	target.texture.colorSpace = SRGBColorSpace;
	const previousTarget = renderer.getRenderTarget();
	renderer.setRenderTarget(target);
	renderer.clear();
	if (detail) showFullDetail(detail);
	renderer.render(scene, camera);
	const pixels = new Uint8Array(pixelWidth * pixelHeight * 4);
	renderer.readRenderTargetPixels(target, 0, 0, pixelWidth, pixelHeight, pixels);
	renderer.setRenderTarget(previousTarget);
	target.dispose();

	const canvas = document.createElement('canvas');
	canvas.width = pixelWidth;
	canvas.height = pixelHeight;
	const context = canvas.getContext('2d');
	if (!context) return null;
	const image = context.createImageData(pixelWidth, pixelHeight);
	for (let row = 0; row < pixelHeight; row++) {
		const source = (pixelHeight - 1 - row) * pixelWidth * 4;
		image.data.set(pixels.subarray(source, source + pixelWidth * 4), row * pixelWidth * 4);
	}
	context.putImageData(image, 0, 0);
	return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85));
}

/**
 * One top-down image per floor, cut just above head height so walls read
 * like a floor plan and the floors above are removed.
 */
export async function renderFloorMaps({ renderer, scene, layout, environmentRoot, detail = null, fallbackGroundY }: FloorMapsOptions): Promise<FloorMap[]> {
	const floors: { id: string | null; name: string | null }[] = layout?.floors?.length ? layout.floors : [{ id: null, name: null }];
	const fallback = floors.some((floor) => !floorBounds(layout, floor.id)) && environmentRoot ? environmentBounds(environmentRoot) : null;
	const maps: FloorMap[] = [];

	for (const floor of floors) {
		const bounds = floorBounds(layout, floor.id) ?? fallback;
		if (!bounds) continue;
		const cutHeight = floorGroundHeight(layout, floor.id, fallbackGroundY) + PLAN_CUT_HEIGHT;
		const blob = await renderPlan(renderer, scene, detail, bounds, cutHeight);
		if (blob) maps.push({ floorId: floor.id, name: floor.name, bounds, blob });
	}

	return maps;
}
